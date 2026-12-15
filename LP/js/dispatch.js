// Termiz xaritasi (2000×1050) bo‘yicha yo‘naltirilgan grafda Dijkstra marshrut hisoblash.
// Node.js siz to‘g‘ridan-to‘g‘ri brauzerda ishlaydi.
import { CONFIG } from './config.js';

let graphPromise = null;

async function loadGraph() {
  if (!graphPromise) {
    graphPromise = fetch('assets/maps/roads.json')
      .then((res) => {
        if (!res.ok) throw new Error('Yo‘llar xaritasi (assets/maps/roads.json) yuklanmadi.');
        return res.json();
      })
      .then((graph) => {
        const edges = graph.map((point) => point.slice(2).map((id) => [id, distance(point, graph[id])]));
        return { graph, edges };
      })
      .catch(error => {
        graphPromise = null;
        throw error;
      });
  }
  return graphPromise;
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.00731;
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const drive = (km) => Math.ceil((km * 60) / 25);
const round = (n) => Math.round(n * 1000) / 1000;

function depotLocation() {
  const x = Number(CONFIG.DEPOT_X ?? 808.1);
  const y = Number(CONFIG.DEPOT_Y ?? 455.4);
  if (!(x >= 0 && x <= 2000 && y >= 0 && y <= 1050)) {
    throw new Error('DEPOT_X va DEPOT_Y Termiz xaritasi chegarasidan tashqarida.');
  }
  return [x, y];
}

function snap(graph, point) {
  let id = -1;
  let radius = 0.24;
  for (let i = 0; i < graph.length; i++) {
    const km = distance(point, graph[i]);
    if (km < radius) {
      radius = km;
      id = i;
    }
  }
  return { point, id, radius };
}

function calculate(graph, edges, origin) {
  const best = new Float64Array(graph.length).fill(Infinity);
  const prev = new Int32Array(graph.length).fill(-1);
  const heap = [];
  function push(item) {
    let i = heap.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent][1] <= item[1]) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = item;
  }
  function pop() {
    const first = heap[0];
    const tail = heap.pop();
    if (heap.length) {
      let i = 0;
      while (2 * i + 1 < heap.length) {
        let j = 2 * i + 1;
        if (j + 1 < heap.length && heap[j + 1][1] < heap[j][1]) j++;
        if (heap[j][1] >= tail[1]) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = tail;
    }
    return first;
  }
  if (origin.id >= 0) {
    best[origin.id] = origin.radius;
    push([origin.id, origin.radius]);
  }
  while (heap.length) {
    const [id, cost] = pop();
    if (cost > best[id]) continue;
    for (const [next, length] of edges[id]) {
      const proposed = cost + length;
      if (proposed < best[next]) {
        prev[next] = id;
        best[next] = proposed;
        push([next, proposed]);
      }
    }
  }
  function direct(end) {
    return end.id < 0 || !Number.isFinite(best[end.id]);
  }
  return {
    km(end) {
      if (end.point[0] === origin.point[0] && end.point[1] === origin.point[1]) return 0;
      return direct(end) ? distance(origin.point, end.point) : best[end.id] + end.radius;
    },
    shape(end) {
      const points = [end.point];
      if (!direct(end) && this.km(end) > 0) {
        for (let i = end.id; i !== -1; i = prev[i]) points.push(graph[i].slice(0, 2));
      }
      points.push(origin.point);
      return { points: points.reverse(), direct: direct(end) };
    },
  };
}

export async function planTrips(rows, capacity, earliest = 0) {
  const { graph, edges } = await loadGraph();
  const depot = depotLocation();
  const home = snap(graph, depot);
  const firstLeg = calculate(graph, edges, home);
  const waiting = [];
  const skipped = [];
  const trips = [];
  for (const row of rows) {
    const reason = !row.point
      ? 'Xaritada joyni belgilang.'
      : !row.kg
        ? 'Qoplarning taxminiy vaznini kiriting.'
        : row.kg > capacity
          ? 'Yuk mashina sig‘imidan ortiq.'
          : null;
    if (reason) skipped.push({ id: row.id, reason });
    else waiting.push({ ...row, loc: snap(graph, row.point), open: minutes(row.from), close: minutes(row.to) });
  }
  waiting.sort((a, b) => a.close - b.close || a.id - b.id);
  while (waiting.length) {
    const trip = { steps: [], parts: [], kg: 0, km: 0 };
    let time = earliest;
    let paths = firstLeg;
    while (waiting.length) {
      let choice = null;
      for (const row of waiting) {
        if (round(trip.kg + row.kg) > capacity) continue;
        const km = paths.km(row.loc);
        const travel = drive(km);
        const arrive = Math.max(row.open, time + travel);
        const idle = arrive - time - travel;
        if (arrive >= row.close || (trip.steps.length && idle > 45)) continue;
        const score = trip.steps.length ? idle * 0.12 + km : row.close * 1e6 + arrive * 100 + km;
        if (!choice || score < choice.score) choice = { row, km, travel, arrive, score };
      }
      if (!choice) break;
      const { row, km, travel, arrive } = choice;
      waiting.splice(waiting.indexOf(row), 1);
      if (!trip.steps.length) trip.start = arrive - travel;
      trip.steps.push({ id: row.id, arrive });
      trip.kg = round(trip.kg + row.kg);
      trip.km += km;
      trip.parts.push(paths.shape(row.loc));
      time = arrive + 15;
      paths = calculate(graph, edges, row.loc);
    }
    if (!trip.steps.length) {
      for (const row of waiting)
        skipped.push({ id: row.id, reason: 'Vaqt oralig‘i o‘tgan yoki juda qisqa.' });
      break;
    }
    const back = paths.km(home);
    trip.end = time + drive(back);
    trip.km = round(trip.km + back);
    trip.parts.push(paths.shape(home));
    trips.push(trip);
  }
  return { depot, trips, skipped };
}
