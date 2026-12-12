// Build one 2:1 mip of known table artwork. Consume the public libwebp
// simple API so no encoder-private structure or ABI version is assumed.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef uint8_t Byte;
extern Byte *WebPDecodeRGBA(const Byte *, size_t, int *, int *);
extern size_t WebPEncodeRGBA(const Byte *, int, int, int, float, Byte **);
extern size_t WebPEncodeLosslessRGBA(const Byte *, int, int, int, Byte **);
extern void WebPFree(void *);

static void require(int ok, const char *why) {
  if (!ok) {
    fprintf(stderr, "%s\n", why);
    exit(1);
  }
}

// Match a box-filter level in display space. Weight premultiplied colours
// before unpremultiplying so glass, hairlines and cut-outs keep clean edges.
static void half(Byte *p, int w, int h, int card) {
  for (int y = 0; y < h / 2; ++y) {
    for (int x = 0; x < w / 2; ++x) {
      const Byte *a = p + 4 * (2 * y * w + 2 * x);
      const Byte *b = a + 4, *c = a + 4 * w, *d = c + 4;
      Byte *out = p + 4 * (y * (w / 2) + x);
      int total = a[3] + b[3] + c[3] + d[3];
      int alpha = total / 4;
      for (int k = 0; k < 3; ++k) {
        int sum = a[k] * a[3] + b[k] * b[3] + c[k] * c[3] + d[k] * d[3];
        int channel = alpha ? sum / total : 0;
        // Even at high quality, chroma subsampling mixes red jewels and
        // gold filigree. Keep 4:4:4 for those pieces with bounded rounding.
        if (!card) channel = ((channel + 3) / 7) * 7;
        out[k] = channel > 255 ? 255 : channel;
      }
      out[3] = alpha;
    }
  }
}

int main(int argc, char **argv) {
  require(argc == 4, "usage: plate-mip card|object input.webp output.webp");
  int card = !strcmp(argv[1], "card");
  require(card || !strcmp(argv[1], "object"), "unknown mode");
  FILE *fp = fopen(argv[2], "rb");
  require(fp && !fseek(fp, 0, SEEK_END), "missing input image");
  long n = ftell(fp);
  require(n > 0 && n <= 1000000, "unexpected input size");
  rewind(fp);
  Byte *bytes = malloc(n);
  require(bytes && fread(bytes, 1, n, fp) == (size_t)n, "input error");
  fclose(fp);
  int w, h;
  Byte *p = WebPDecodeRGBA(bytes, n, &w, &h);
  free(bytes);
  require(p && w <= 2048 && h <= 2048 && !(w % 2) && !(h % 2), "expected even source dimensions");
  half(p, w, h, card);
  Byte *out;
  size_t size = card ? WebPEncodeRGBA(p, w / 2, h / 2, w * 2, 94, &out)
                     : WebPEncodeLosslessRGBA(p, w / 2, h / 2, w * 2, &out);
  WebPFree(p);
  require(size > 0, "encode failed");
  fp = fopen(argv[3], "wb");
  require(fp && fwrite(out, 1, size, fp) == size && !fclose(fp), "output error");
  WebPFree(out);
  return 0;
}
