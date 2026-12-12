// Offline, single-worker diffuse transport for Vesper. Build and invoke
// from transport.py. Embree supplies intersections and occlusion queries.
// All energy, normals, path sampling, visibility and lamp selection live here.
#include <embree4/rtcore.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <exception>
#include <vector>

namespace {
struct V {
    float x, y, z;
    V operator+(V b) const { return {x+b.x, y+b.y, z+b.z}; }
    V operator-(V b) const { return {x-b.x, y-b.y, z-b.z}; }
    V operator*(V b) const { return {x*b.x, y*b.y, z*b.z}; }
    V operator*(float b) const { return {x*b, y*b, z*b}; }
    float peak() const { return std::max(x, std::max(y, z)); }
};
struct Corner { V p, n; };
struct Paint { uint8_t r, g, b, kind; };
struct Result { float visibility; V extra[3]; };
struct Finish { V rho; bool emitter; };
static_assert(sizeof(Corner) == 24 && sizeof(Paint) == 4 && sizeof(Result) == 40);

float dot(V a, V b) { return a.x*b.x + a.y*b.y + a.z*b.z; }
V cross(V a, V b) {
    return {a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x};
}
V unit(V a) { return a * (1.f / std::sqrt(std::max(1.e-30f, dot(a, a)))); }
float square(float x) { return x*x; }
float wrap(float x) { return x - std::floor(x); }
constexpr float tau = 6.28318530718f;

struct Frame {
    V n, tangent, bitangent;
    explicit Frame(V normal): n(normal) {
        const V guide = std::abs(n.y) < .9f ? V{0,1,0} : V{1,0,0};
        tangent = unit(cross(guide, n));
        bitangent = cross(n, tangent);
    }
    V cosine(float r2, float theta) const {
        // p(w)=cos(w)/pi, cancelling the diffuse BRDF's 1/pi and cos(w).
        return n * std::sqrt(1.f-r2)
            + (tangent*std::cos(theta) + bitangent*std::sin(theta))*std::sqrt(r2);
    }
};

uint32_t scramble(uint32_t x) {
    x ^= x >> 16; x *= 0x7feb352dU;
    x ^= x >> 15; x *= 0x846ca68bU;
    return x ^ (x >> 16);
}
float radical(uint32_t index, uint32_t base) {
    float s = 0, place = 1.f;
    while (index > 0) {
        place /= float(base);
        s += float(index % base) * place;
        index /= base;
    }
    return s;
}
struct Sequence {
    float radius, phase;
    float secondary[6];
    V aperture;
};
Sequence makeSample(uint32_t j, uint32_t samples) {
    // A stratified, sunflower disk for the receiver. Extra bounces use
    // shifted Halton dimensions so successive directions are independent.
    Sequence s{};
    s.radius = (float(j)+.5f)/float(samples);
    s.phase = wrap(.38196601125f*float(j));
    const int bases[] = {2,3,5,7,11,13};
    for (int k=0;k<6;++k) s.secondary[k]=radical(j+1, bases[k]);
    // Three independent standard-normal offsets for the area source.
    float a = std::sqrt(-2.f*std::log(radical(j+1,17)));
    float b = tau*radical(j+1,19);
    s.aperture = {a*std::cos(b), a*std::sin(b),
        std::sqrt(-2.f*std::log(radical(j+1,23)))*std::cos(tau*radical(j+1,29))};
    return s;
}

struct House {
    RTCDevice device = rtcNewDevice("threads=1");
    RTCScene scene = device ? rtcNewScene(device) : nullptr;
    RTCGeometry mesh = scene ? rtcNewGeometry(device, RTC_GEOMETRY_TYPE_TRIANGLE) : nullptr;
    std::vector<Finish> finishes;
    bool garden;
    V warm;
    const V sky{.73f,.84f,1.f};
    std::array<V,6> lights;

    ~House() {
        if (mesh) rtcReleaseGeometry(mesh);
        if (scene) rtcReleaseScene(scene);
        if (device) rtcReleaseDevice(device);
    }
    bool build(uint32_t count, const V* xyz, const Paint* paints, int flags) {
        if (!mesh) return false;
        const bool cold = flags & 1;
        garden = flags & 2;
        warm = cold ? V{.53f,.805f,1.f} : V{1.f,.672f,.4f};
        const float sideHeight = flags & 4 ? 9.4f : 4.1f;
        lights.fill({0,4.8f,0});
        lights[0] = {-10.f,sideHeight,-5.7f};
        lights[3] = {-10.f,sideHeight, 5.7f};
        void* p = rtcSetNewGeometryBuffer(mesh, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3,
                                           sizeof(V), size_t(count)*3);
        auto* idx = static_cast<uint32_t*>(rtcSetNewGeometryBuffer(
            mesh, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, count));
        if (!p || !idx) return false;
        std::memcpy(p, xyz, size_t(count)*3*sizeof(V));
        for (uint32_t i=0;i<count*3;++i) idx[i]=i;
        rtcCommitGeometry(mesh);
        rtcAttachGeometry(scene, mesh);
        rtcCommitScene(scene);
        if (rtcGetDeviceError(device) != RTC_ERROR_NONE) return false;
        finishes.resize(count);
        for (uint32_t i=0;i<count;++i) {
            Paint t = paints[i];
            V rho = {square(t.r/255.f), square(t.g/255.f), square(t.b/255.f)};
            if (t.kind==1) rho = rho*.48f;
            if (t.kind==5) rho = cold ? V{.13f,.157f,.176f} : V{.21f,.158f,.125f};
            // Preserve hue, cap reflectance and keep lamp power separate.
            if (t.kind!=3 && rho.peak()>.91f) rho = rho*(.91f/rho.peak());
            finishes[i] = {rho, t.kind==3};
        }
        return true;
    }
    static RTCRay beam(V p, V w, float end) {
        return RTCRay{p.x,p.y,p.z,.0001f,w.x,w.y,w.z,0.f,end,~0U,0,0};
    }
    V direct(V p, V n, const Sequence& sample, uint32_t lightID, uint64_t& queries) const {
        // Match the scale and spectrum of the first transfer pass. Indoor
        // lamp sampling is 4:1:1. Outdoors a shared sun spans both halls.
        V w, colour;
        float falloff;
        if (garden) {
            w = V{-53,83,-84} + sample.aperture*.43f;
            colour = warm*.55f + sky*.45f;
            falloff = 2.05f;
        } else {
            w = lights[lightID] + sample.aperture*.72f - p;
            colour = lightID%3 == 0 ? warm*.51f + sky*.49f : warm;
            falloff = 1.32f / (1.f + .009f*dot(w,w));
        }
        const float cosine = dot(n, unit(w));
        if (cosine<=0) return {};
        // Unnormalized segment. Stop just before the sampled emitter.
        RTCRay ray = beam(p,w,.9998f);
        ++queries;
        rtcOccluded1(scene,&ray);
        return ray.tfar<0 ? V{} : colour*(cosine*falloff);
    }

    Result gather(Corner receiver, uint32_t seed, const std::vector<Sequence>& seq,
                  uint64_t* queries) const {
        Result sum{};
        if (dot(receiver.n,receiver.n)<.001f) return sum;
        Frame basis(unit(receiver.n));
        const uint32_t count=uint32_t(seq.size());
        float shift[7];
        for (int k=0;k<7;++k) shift[k]=float(scramble(seed+k)>>8)*(1.f/16777216.f);
        for (uint32_t j=0;j<count;++j) {
            const Sequence& s = seq[j];
            V p = receiver.p + basis.n*.004f;
            V w = basis.cosine(s.radius, tau*(s.phase+shift[0]));
            V throughput{1,1,1};
            for (uint32_t depth=0;depth<4;++depth) {
                RTCRayHit hit{};
                hit.ray = beam(p,w,100.f);
                hit.hit.geomID=RTC_INVALID_GEOMETRY_ID;
                ++queries[depth];
                rtcIntersect1(scene,&hit);
                const bool miss=hit.hit.geomID==RTC_INVALID_GEOMETRY_ID;
                const float d=hit.ray.tfar;
                if (!depth) {
                    sum.visibility+=1.f-.57f*std::exp(-2.8f*d)-.43f*std::exp(-.46f*d);
                }
                // The first segment already contributes in indirect.py.
                // A direct escape or a lamp here cannot earn another bounce.
                if (miss) {
                    if (depth) sum.extra[depth-1]=sum.extra[depth-1]+throughput*sky*(garden?.44f:.13f);
                    break;
                }
                Finish surface=finishes[hit.hit.primID];
                if (surface.emitter) {
                    if (depth) sum.extra[depth-1]=sum.extra[depth-1]+throughput*surface.rho*2.55f;
                    break;
                }
                throughput=throughput*surface.rho;
                if (throughput.peak() < .00008f) break;
                V n=unit({hit.hit.Ng_x,hit.hit.Ng_y,hit.hit.Ng_z});
                if (dot(n,w)>0) n=n*(-1.f);
                p = p+w*d+n*.0012f;
                if (depth) {
                    uint32_t offset=scramble(seed+depth+7);
                    V incoming=direct(p,n,seq[(j+offset)%count],(j+offset)%6,queries[4]);
                    sum.extra[depth-1]=sum.extra[depth-1]+throughput*incoming;
                }
                if (depth==3) break;
                // Re-evaluate the tangent frame at each actual intersection.
                uint32_t k=depth*2;
                w=Frame(n).cosine(wrap(s.secondary[k]+shift[k+1]),
                                  tau*wrap(s.secondary[k+1]+shift[k+2]));
            }
        }
        sum.visibility/=float(count);
        for (V& b : sum.extra) b=b*(1.f/float(count));
        return sum;
    }
};
} // namespace

extern "C" int solve(uint32_t triangles, const V* xyz, const Paint* tags, int flags,
                     uint32_t points, const Corner* corners, uint32_t samples,
                     uint32_t seed, Result* result, uint64_t* queries) {
    if (!triangles || !points || !samples) return 1;
    try {
        House house;
        if (!house.build(triangles,xyz,tags,flags)) return 2;
        std::vector<Sequence> seq(samples);
        for (uint32_t j=0;j<samples;++j) seq[j]=makeSample(j,samples);
        for (uint32_t k=0;k<points;++k)
            result[k]=house.gather(corners[k],scramble(k^seed),seq,queries);
        return rtcGetDeviceError(house.device)==RTC_ERROR_NONE ? 0 : 3;
    } catch (const std::exception&) {
        return 4;
    }
}
