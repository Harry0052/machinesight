/* WebAssembly entry points for the browser demo. The browser copies the three
 * input files into module memory and reads the three rendered reports back.
 * All analysis is the same C code the CLI uses (parse.c, compare.c, report.c).
 * Ownership: buffers returned by ms_wasm_alloc are owned by the caller until
 * passed to ms_wasm_free; report text is owned by the module until the next
 * ms_wasm_run or ms_wasm_reset. */
#include <stdlib.h>
#include <string.h>

#include "machinesight/ms.h"

static char *g_summary;
static char *g_findings;
static char *g_intervals;
static MsError g_error;

void ms_wasm_reset(void);

void *ms_wasm_alloc(size_t n)
{
    return malloc(n == 0 ? 1 : n);
}

void ms_wasm_free(void *p)
{
    free(p);
}

void ms_wasm_reset(void)
{
    free(g_summary);
    free(g_findings);
    free(g_intervals);
    g_summary = g_findings = g_intervals = NULL;
    memset(&g_error, 0, sizeof g_error);
}

int ms_wasm_run(const char *machine, size_t machine_len, const char *reference,
                size_t reference_len, const char *sidecar, size_t sidecar_len)
{
    MsConfig cfg;
    MsSample *m = NULL, *r = NULL;
    size_t mc = 0, rc = 0;
    MsReport report;
    MsStatus st;

    ms_wasm_reset();
    memset(&report, 0, sizeof report);
    st = ms_parse_sidecar(sidecar, sidecar_len, "sidecar.txt", &cfg, &g_error);
    if (st == MS_OK) {
        st = ms_parse_csv(machine, machine_len, "machine.csv", &m, &mc, &g_error);
    }
    if (st == MS_OK) {
        st = ms_parse_csv(reference, reference_len, "reference.csv", &r, &rc, &g_error);
    }
    if (st == MS_OK) {
        st = ms_compare(&cfg, m, mc, r, rc, &report, &g_error);
    }
    if (st == MS_OK) {
        st = ms_render_summary(&cfg, &report, &g_summary, &g_error);
    }
    if (st == MS_OK) {
        st = ms_render_findings(&report, &g_findings, &g_error);
    }
    if (st == MS_OK) {
        st = ms_render_intervals(&report, &g_intervals, &g_error);
    }
    ms_report_free(&report);
    free(m);
    free(r);
    return (int)st;
}

const char *ms_wasm_summary(void)
{
    return g_summary;
}
const char *ms_wasm_findings(void)
{
    return g_findings;
}
const char *ms_wasm_intervals(void)
{
    return g_intervals;
}
const char *ms_wasm_error(void)
{
    return g_error.message;
}
int ms_wasm_error_line(void)
{
    return (int)g_error.line;
}
const char *ms_wasm_version(void)
{
    return MS_VERSION;
}
