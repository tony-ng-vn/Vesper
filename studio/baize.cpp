// Short diffuse visibility paths and a finite key over one physical table.
// The input is the exact triangle interval recorded in geometry.tables.json.
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <vector>

namespace {
constexpr float pi=3.14159265359f;
struct V { float x,y,z; };
struct Ray { V d; float range; };
uint32_t stir(uint32_t x) {
    x^=x>>16; x*=0x7feb352dU; x^=x>>15; x*=0x846ca68bU; return x^(x>>16);
}
float rnd(uint32_t x) { return float(stir(x)>>8)*(1.f/16777216.f); }
bool blocked(RTCScene scene, V p, V v, float range) {
    RTCRay ray{p.x,p.y,p.z,.00015f,v.x,v.y,v.z,0.f,range,~0U,0,0};
    rtcOccluded1(scene, &ray);
    return ray.tfar<0;
}
}
int main(int argc, char** args) {
    if(argc!=13) return 2;
    const uint32_t first=std::stoul(args[2]), count=std::stoul(args[3]);
    const float cx=std::stof(args[4]), cz=std::stof(args[5]), radius=std::stof(args[6]);
    const int n=std::stoi(args[7]), width=std::stoi(args[8]), samples=std::stoi(args[9]);
    const bool nave=std::stoi(args[10])!=0;
    const float height=std::stof(args[12]);
    if(!count||count>200000||width<32||width>2048||samples<8||samples>1024) return 2;
    std::ifstream src(args[1],std::ios::binary);
    src.seekg(first*36);
    RTCDevice device=rtcNewDevice("threads=1");
    RTCScene scene=rtcNewScene(device);
    RTCGeometry mesh=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
    void* vert=rtcSetNewGeometryBuffer(mesh,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,12,count*3);
    auto* idx=static_cast<uint32_t*>(rtcSetNewGeometryBuffer(
        mesh,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,12,count));
    if (!idx||!vert||!src.read(static_cast<char*>(vert),count*36)) return 3;
    for(uint32_t j=0;j<3*count;++j) idx[j]=j;
    rtcCommitGeometry(mesh); rtcAttachGeometry(scene,mesh); rtcCommitScene(scene);
    if(rtcGetDeviceError(device)!=RTC_ERROR_NONE) return 4;
    std::vector<uint8_t> out(width*width,0);
    std::vector<Ray> rays;
    for(int j=0;j<samples;++j) {
        const float u=(j+.5f)/samples;
        const float t=j*2*pi*.38196601125f;
        // Exponential cutoff keeps the shadow under the piece that casts it.
        rays.push_back({{std::sqrt(u)*std::sin(t),std::sqrt(1-u),std::sqrt(u)*std::cos(t)},
          .004f-.158f*std::log(1-rnd(j+31))});
    }
    const int keySamples=samples/3;
    const float facet=2*pi/n;
    for(int i=0;i<width*width;++i) {
        const float x=((i%width+.5f)*2/width-1), z=((i/width+.5f)*2/width-1);
        // Same segments and radius ratios as the two raised cylinders.
        const float a=std::atan2(x,z);
        const float k=std::sqrt(x*x+z*z)*std::cos(a-facet*(std::floor(a/facet)+.5f))/std::cos(pi/n);
        if (!height && k>.928f) continue;
        V p{cx+x*radius, height>0?height+.00065f:k<.76f?1.0066f:.9946f, cz+z*radius};
        const float angle=2*pi*rnd(i+9);
        const float co=std::cos(angle),si=std::sin(angle);
        int contact=0,key=0;
        for(int s=0;s<samples;s++){
            const Ray ray=rays[s];
            V v{co*ray.d.x-si*ray.d.z,ray.d.y,si*ray.d.x+co*ray.d.z};
            contact+=blocked(scene,p,v,rays[(s+int(rnd(i+32)*samples))%samples].range);
            if(s%3==0&&s/3<keySamples){
                V d=nave?V{-5.3f,8.3f,-8.4f}:V{-1.6f-p.x,5.1f-p.y,1.3f-p.z};
                d.x+=v.x*.87f; d.z+=v.z*.87f;
                key+=blocked(scene,p,d,.996f);
            }
        }
        const float edge = height>0 ? std::clamp((1.f-std::max(std::abs(x),std::abs(z)))*13.f,0.f,1.f) : 1.f;
        const float occlusion=edge*(.73f*contact/samples+.27f*key/keySamples);
        out[i]=static_cast<uint8_t>(std::min(255.f,.5f+255*occlusion));
    }
    std::ofstream dst(args[11],std::ios::binary);
    dst.write(reinterpret_cast<const char*>(out.data()),out.size());
    rtcReleaseGeometry(mesh);rtcReleaseScene(scene);rtcReleaseDevice(device);
    return dst?0:5;
}
