import { G, box, put, add } from './kit.js';

/** Fixed scenery behind the editable objects; the foreground stays open. */
export function classroomBackdrop() {
  const g = G();
  add(g,
    put(box(400, 24, 0.12, '#eee9dc', 0), 0, 12, -8.08),
    put(box(400, 0.16, 0.08, '#aea58f', 0), 0, 0.08, -7.98),
    put(box(9.4, 2.7, 0.12, '#a58a62'), 0, 2.2, -7.92),
    put(box(9.1, 2.4, 0.05, '#426b5b'), 0, 2.2, -7.83),
    put(box(9.4, 0.1, 0.3, '#b9ad92'), 0, 0.86, -7.75),
    put(box(0.22, 0.04, 0.045, '#f5efdb'), -2.8, 0.935, -7.7),
    put(box(0.32, 0.12, 0.16, '#6f786b'), 3.3, 0.97, -7.72),
  );
  for (const side of [-1, 1]) {
    add(g,
      put(box(2.5, 2.8, 0.12, '#b9ad92'), side * 6.7, 2.25, -7.92),
      put(box(2.3, 2.6, 0.05, '#c3dce0'), side * 6.7, 2.25, -7.83),
      put(box(0.07, 2.6, 0.06, '#eee9dc'), side * 6.7, 2.25, -7.78),
      put(box(2.3, 0.07, 0.06, '#eee9dc'), side * 6.7, 2.25, -7.78),
      put(box(2.65, 0.1, 0.3, '#b9ad92'), side * 6.7, 0.85, -7.75),
    );
  }
  return g;
}
