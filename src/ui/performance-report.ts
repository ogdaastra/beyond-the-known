/** Only query identifying information on an explicit copy request. */
function gpu(canvas: HTMLCanvasElement): string {
  try {
    const gl = canvas.getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && info) {
      const renderer: unknown = gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
      if (typeof renderer === 'string' && renderer) return renderer;
    }
  } catch {
    // Privacy settings may restrict renderer queries.
  }
  return 'Unavailable';
}

export function performanceReport(readout: string): string {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  return [
    readout,
    canvas ? `Drawing buffer ${canvas.width} × ${canvas.height}` : '',
    `GPU ${canvas ? gpu(canvas) : 'Unavailable'}`,
    `Browser ${navigator.userAgent}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Copies a report, or lays it out to be copied by hand where the browser does not let a page do that. */
export async function copyReport(
  readout: string,
  status: HTMLElement,
  manual: HTMLTextAreaElement,
): Promise<void> {
  const report = performanceReport(readout);
  manual.hidden = true;
  try {
    await navigator.clipboard.writeText(report);
    status.textContent = 'Copied';
  } catch {
    status.textContent = 'Select and copy below';
    manual.value = report;
    manual.hidden = false;
    manual.select();
  }
}

export function createReportControls(readout: HTMLElement) {
  const copy = document.createElement('button');
  copy.textContent = 'Copy performance report';
  copy.title = 'Include GPU and browser details (Shift+F3)';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const manual = document.createElement('textarea');
  manual.readOnly = true;
  manual.hidden = true;
  manual.setAttribute('aria-label', 'Performance report');
  copy.onclick = () => copyReport(readout.textContent, status, manual);
  return { copy, status, manual };
}
