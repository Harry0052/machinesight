/* libFuzzer target: untrusted CSV bytes must never crash, leak or overrun. */
#include <stdint.h>
#include <stdlib.h>

#include "machinesight/ms.h"

int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size);

int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size)
{
    MsSample *samples = NULL;
    size_t count = 0;
    MsError err;
    if (ms_parse_csv((const char *)data, size, "fuzz.csv", &samples, &count, &err) == MS_OK) {
        free(samples);
    }
    return 0;
}
