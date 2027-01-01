// What is drawn round a spot on a photo: which part of the photo the question is
// about. Plain arithmetic, in the photo's own pixels.

export function bounds(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/**
 * The part to cut out: what was drawn round, with a little room so that the
 * model sees what it is part of, and never a sliver.
 */
export function cropFor(points, width, height) {
  const drawn = bounds(points);
  const room = Math.max(drawn.width, drawn.height) * 0.08;
  const least = Math.min(width, height) * 0.14;
  const w = Math.min(width, Math.max(drawn.width + room * 2, least));
  const h = Math.min(height, Math.max(drawn.height + room * 2, least));
  const x = Math.min(width - w, Math.max(0, drawn.x + drawn.width / 2 - w / 2));
  const y = Math.min(height - h, Math.max(0, drawn.y + drawn.height / 2 - h / 2));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}

/** The cut part as a picture for the model: what lies outside the line is dimmed. */
export function cutOut(source, points) {
  const crop = cropFor(points, source.width, source.height);
  const long = Math.max(crop.width, crop.height);
  // A small spot is enlarged, so that the model can see it at all.
  const scale = Math.min(1024, Math.max(448, long)) / long;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(crop.width * scale));
  canvas.height = Math.max(1, Math.round(crop.height * scale));
  const pen = canvas.getContext('2d');
  pen.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  const path = new Path2D();
  points.forEach(([px, py], i) => path[i ? 'lineTo' : 'moveTo']((px - crop.x) * scale, (py - crop.y) * scale));
  path.closePath();
  const outside = new Path2D();
  outside.rect(0, 0, canvas.width, canvas.height);
  outside.addPath(path);
  pen.fillStyle = 'rgb(0 0 0 / 0.6)';
  pen.fill(outside, 'evenodd');
  return canvas;
}
