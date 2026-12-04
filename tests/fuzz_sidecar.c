/* libFuzzer target: untrusted sidecar bytes. */
#include <stdint.h>

#include "machinesight/ms.h"

int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size);

int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size)
{
    MsConfig cfg;
    MsError err;
    (void)ms_parse_sidecar((const char *)data, size, "fuzz.txt", &cfg, &err);
    return 0;
}
