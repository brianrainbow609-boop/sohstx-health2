export const ground = ['#306879', '#4e7750', '#315943', '#777b67'];
export const colors = {
  hall: '#ebbc6a', road: '#a9ada4', avenue: '#d1d4c8', bridge: '#c79f78',
  home: '#7ed389', shop: '#69c6eb', factory: '#ed9d63', power: '#edc85c',
  water: '#83afff', park: '#80c8a6', clinic: '#e58ca3', school: '#c1a8ef',
  bus: '#f3a64c', depot: '#8fabb5', mine: '#ada19a', lumber: '#bd9665', fire: '#f67f72',
};

export function terrainDetails(ctx, type, px, py, scale, variant) {
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(scale / 32, scale / 32);
  const x = 6 + variant * 3;
  if (type === 0) {
    ctx.fillStyle = '#a5d6dd38';
    ctx.fillRect(x, 9, 13, 1);
    ctx.fillRect(19 - variant * 2, 21, 8, 1);
  } else if (type === 2) {
    ctx.fillStyle = '#224c36';
    ctx.fillRect(x + 4, 12, 12, 14);
    ctx.fillStyle = '#8caf6b';
    triangle(ctx, x + 3, 5, 12, 14);
    ctx.fillStyle = '#5c905e';
    triangle(ctx, x + 11, 12, 15, 13);
  } else if (type === 3) {
    ctx.fillStyle = '#a1a18c';
    triangle(ctx, 5, 5 + variant, 23, 20 - variant);
    ctx.fillStyle = '#656b5b';
    triangle(ctx, 13, 14, 15, 11);
  } else {
    ctx.fillStyle = '#b4bb7b58';
    ctx.fillRect(x, 20 - variant * 3, 3, 1);
  }
  ctx.restore();
}

function triangle(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.fill();
}

export function building(ctx, plot, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale / 32, scale / 32);
  const rect = (color, ...bounds) => { ctx.fillStyle = color; ctx.fillRect(...bounds); };
  const shadow = '#253833';
  const light = '#ffedcc';
  if (plot.level === 0) {
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = '#263d36';
    ctx.strokeRect(7, 7, 18, 18);
  } else if (plot.type === 'home') {
    for (let n = 0; n < plot.level; n++) {
      const left = 5 + n * 7;
      const top = 12 - n * 2;
      rect(shadow, left, top + 4, 9, 11);
      ctx.fillStyle = '#ab644d';
      triangle(ctx, left - 1, top - 2, 11, 8);
      rect(light, left + 3, top + 8, 3, 4);
    }
  } else if (plot.type === 'shop') {
    const top = 17 - 4 * plot.level;
    rect('#25465d', 7, top, 18, 25 - top);
    for (let row = top + 3; row <= 19; row += 4) {
      rect('#def2f4', 9, row, 5, 2);
      rect('#def2f4', 17, row, 5, 2);
    }
    rect('#f5af7a', 7, 22, 18, 3);
  } else if (plot.type === 'factory' || plot.type === 'power') {
    rect('#4b4540', 6, 15, 21, 11);
    for (let n = 0; n < (plot.level || 2); n++) {
      rect('#53483c', 10 + n * 6, 7 - n, 4, 11);
      rect('#f5e2ae', 10 + n * 6, 10 - n, 4, 2);
    }
  } else if (plot.type === 'water') {
    rect(shadow, 10, 15, 3, 11);
    rect(shadow, 20, 15, 3, 11);
    rect('#32678e', 8, 7, 17, 11);
    rect('#c4e7fa', 10, 8, 13, 3);
  } else if (plot.type === 'park' || plot.type === 'lumber') {
    ctx.fillStyle = '#306148';
    triangle(ctx, 5, 7, 13, 15);
    triangle(ctx, 13, 5, 14, 18);
    rect(plot.type === 'park' ? light : '#774b36', 9, 23, 15, 3);
  } else if (plot.type === 'mine') {
    rect('#57504b', 6, 12, 20, 14);
    rect('#241f1e', 11, 17, 10, 9);
    rect('#d2b588', 8, 14, 16, 3);
  } else if (plot.type === 'depot') {
    rect('#4c6973', 6, 9, 20, 16);
    rect('#a7bac2', 6, 8, 20, 4);
    rect('#223d44', 10, 16, 6, 9);
    rect('#223d44', 19, 16, 4, 9);
  } else if (plot.type === 'bus') {
    rect(shadow, 6, 13, 20, 10);
    rect('#cce8e5', 9, 15, 12, 3);
    rect(shadow, 8, 23, 4, 3);
    rect(shadow, 21, 23, 4, 3);
  } else {
    const civic = plot.type === 'hall' || plot.type === 'school';
    rect(shadow, 7, 14, 18, 12);
    if (civic) {
      ctx.fillStyle = plot.type === 'school' ? '#655386' : '#8e554a';
      triangle(ctx, 5, 6, 22, 10);
      for (let n = 0; n < 3; n++) rect(light, 10 + n * 5, 16, 2, plot.type === 'school' ? 4 : 9);
    } else if (plot.type === 'clinic') {
      rect(light, 14, 15, 4, 10);
      rect(light, 11, 18, 10, 4);
    } else {
      rect('#f19279', 9, 16, 14, 9);
      rect(light, 10, 18, 12, 1);
    }
  }
  ctx.restore();
}
