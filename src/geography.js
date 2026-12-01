export const bounds = { west: 101.127, south: 4.321, east: 101.169, north: 4.352 };
export const origin = [101.1388, 4.3365];
const eastMetres = 111000 * Math.cos(origin[1] * Math.PI / 180);
const northMetres = 110580;
export const project = (lon, lat) => [(lon - origin[0]) * eastMetres, (origin[1] - lat) * northMetres];
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const midpoint = points => points.reduce(
  (sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length], [0, 0]);
export const extent = points => points.reduce(([l,t,r,b], [x,z]) =>
  [Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(b,z)], [Infinity,Infinity,-Infinity,-Infinity]);
export function inside([x,z], ring) {
  let contained = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a,b] = ring[i], [c,d] = ring[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) contained = !contained;
  }
  return contained;
}
export function nearestOnSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const length2 = dx * dx + dz * dz;
  const t = length2 ? Math.max(0, Math.min(1, ((p[0]-a[0])*dx+(p[1]-a[1])*dz)/length2)) : 0;
  return [a[0]+dx*t,a[1]+dz*t];
}
export function elevationSampler({cols,rows,heights,frame:[left,top,right,bottom]}) {
  return (x,z) => {
    const u = Math.max(0,Math.min(cols-1,(x-left)/(right-left)*(cols-1)));
    const v = Math.max(0,Math.min(rows-1,(z-top)/(bottom-top)*(rows-1)));
    const i = Math.min(cols-2, Math.floor(u)), j = Math.min(rows-2, Math.floor(v));
    const k = i+j*cols, a = u-i, b = v-j;
    return heights[k]*(1-a)*(1-b)+heights[k+1]*a*(1-b)+heights[k+cols]*(1-a)*b+heights[k+cols+1]*a*b;
  };
}
