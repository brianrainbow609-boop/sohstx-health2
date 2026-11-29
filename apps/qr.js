// QR Model 2, version 4-L. One block of 80 data and 20 correction codewords.
// Row and column masks use pattern 0. The format value is L / mask 0.
const size = 33;
const dataWords = 80;
const parityWords = 20;
const maskFormat = 0x77c4;

function multiply(a, b) {
  let product = 0;
  for (; b; b >>>= 1) {
    if (b & 1) product ^= a;
    a = (a << 1) ^ ((a & 0x80) ? 0x11d : 0);
  }
  return product;
}

function parity(data) {
  let generator = [1];
  let root = 1;
  for (let exponent = 0; exponent < parityWords; exponent++) {
    const next = new Uint8Array(generator.length + 1);
    generator.forEach((coef, index) => {
      next[index] ^= coef;
      next[index + 1] ^= multiply(coef, root);
    });
    generator = next;
    root = multiply(root, 2);
  }
  const remainder = new Uint8Array(data.length + parityWords);
  remainder.set(data);
  for (let offset = 0; offset < data.length; offset++) {
    const factor = remainder[offset];
    generator.forEach((coef, index) => { remainder[offset + index] ^= multiply(coef, factor); });
  }
  return remainder.slice(data.length);
}

function codewords(bytes) {
  const bits = [];
  function append(value, count) {
    for (let i = count - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  }
  if (bytes.some(value => value >= 128)) {
    append(7, 4);
    append(26, 8); // UTF-8 ECI
  }
  append(4, 4);
  append(bytes.length, 8);
  for (const value of bytes) append(value, 8);
  if (bits.length > dataWords * 8) throw Error('Data exceeds QR code capacity.');
  append(0, Math.min(4, dataWords * 8 - bits.length));
  append(0, (8 - bits.length % 8) % 8);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) {
    words.push(bits.slice(i, i + 8).reduce((value, bit) => value * 2 + bit, 0));
  }
  for (let pad = 0; words.length < dataWords; pad++) words.push(pad % 2 === 0 ? 0xec : 0x11);
  return [...words, ...parity(words)];
}

export function qrModules(bytes) {
  const modules = Array.from({ length: size }, () => Array(size).fill(null));
  const set = (x, y, bit) => {
    if (x >= 0 && x < size && y >= 0 && y < size) modules[y][x] = Number(bit);
  };
  for (let i = 8; i < size - 8; i++) {
    set(i, 6, i % 2 === 0);
    set(6, i, i % 2 === 0);
  }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        set(x + dx, y + dy, distance !== 2 && distance !== 4);
      }
    }
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) set(26 + dx, 26 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const format = i => (maskFormat >>> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, format(i));
  set(8, 7, format(6));
  set(8, 8, format(7));
  set(7, 8, format(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, format(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, format(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, format(i));
  set(8, size - 8, 1);

  const words = codewords(bytes);
  let index = 0;
  for (let right = size - 1, upward = true; right >= 1; right -= 2, upward = !upward) {
    if (right === 6) right--;
    for (let vertical = 0; vertical < size; vertical++) {
      const y = upward ? size - 1 - vertical : vertical;
      for (const x of [right, right - 1]) {
        if (modules[y][x] !== null) continue;
        const bit = (words[index >>> 3] >>> (7 - index % 8)) & 1;
        set(x, y, bit ^ Number((x + y) % 2 === 0));
        index++;
      }
    }
  }
  return modules;
}

export function qrSvg(bytes) {
  const modules = qrModules(bytes);
  const namespace = 'http://www.w3.org/2000/svg';
  const image = document.createElementNS(namespace, 'svg');
  image.setAttribute('viewBox', '-4 -4 41 41');
  image.setAttribute('role', 'img');
  image.setAttribute('aria-label', 'Generated QR code');
  image.setAttribute('shape-rendering', 'crispEdges');
  const paper = document.createElementNS(namespace, 'rect');
  paper.setAttribute('x', '-4');
  paper.setAttribute('y', '-4');
  paper.setAttribute('width', '41');
  paper.setAttribute('height', '41');
  paper.setAttribute('fill', 'white');
  const ink = document.createElementNS(namespace, 'path');
  ink.setAttribute('d', modules.flatMap((row, y) => row.flatMap((bit, x) => bit ? ['M' + x + ' ' + y + 'h1v1h-1z'] : [])).join(''));
  ink.setAttribute('fill', 'black');
  image.append(paper, ink);
  return image;
}
