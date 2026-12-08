'use strict';

const search = document.querySelector('#search');
const version = document.querySelector('#version');
const groups = [...document.querySelectorAll('.lesson-group')];
const count = document.querySelector('#count');

function normalize(text) {
  return text.toLowerCase().replaceAll('ي', 'ی').replaceAll('ك', 'ک').replace(/[\s\u200c]+/g, ' ').trim();
}

function filterLessons() {
  const words = normalize(search.value).split(' ');
  let visible = 0;
  for (const group of groups) {
    let matches = 0;
    for (const row of group.querySelectorAll('li')) {
      const title = normalize([...row.firstElementChild.children].map(element => element.textContent).join(' '));
      row.hidden = !words.every(word => title.includes(word))
        || (version.value !== '' && !row.dataset.versions.split(',').includes(version.value));
      if (!row.hidden) matches++;
    }
    group.hidden = matches === 0;
    visible += matches;
  }
  count.textContent = visible ? `${visible.toLocaleString('fa-IR')} عنوان` : 'عنوانی پیدا نشد.';
}
search.addEventListener('input', filterLessons);
version.addEventListener('change', filterLessons);
filterLessons();

const vertex = `#version 300 es
in vec2 aPosition;
uniform float uTime;
uniform float uAmount;
uniform bool uPoster;
uniform float uAspect;
out vec2 vUV;

void main() {
  vUV = aPosition * 0.5 + 0.5;
  if (uPoster) {
    gl_Position = vec4(aPosition, 0.0, 1.0);
    return;
  }
  float angle = uAmount * sin(uTime + 1.0);
  float c = cos(angle);
  float s = sin(angle);
  vec2 position = mat2(c, s, -s, c) * aPosition;
  gl_Position = vec4(position.x / uAspect, position.y, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vUV;
uniform float uTime;
uniform float uAmount;
uniform bool uPoster;
uniform sampler2D uImage;
out vec4 outColor;

void main() {
  if (uPoster) {
    vec2 uv = vUV;
    uv.x += uAmount * 0.07 * sin(uv.y * 22.0 + uTime * 2.0);
    outColor = texture(uImage, uv);
  } else {
    outColor = vec4(vUV.x, 0.45 + vUV.y * 0.55, 0.75, 1.0);
  }
}`;

const canvas = document.querySelector('#demo');
const mode = document.querySelector('#mode');
const amount = document.querySelector('#amount');
const run = document.querySelector('#run');
const status = document.querySelector('#demo-status');
document.querySelector('#shader-source').textContent = vertex + '\n\n' + fragment;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createPoster(gl) {
  const image = document.createElement('canvas');
  image.width = 640;
  image.height = 320;
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#142336';
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.strokeStyle = '#466478';
  ctx.beginPath();
  for (let x = 0; x < image.width; x += 24) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, image.height);
  }
  for (let y = 0; y < image.height; y += 24) {
    ctx.moveTo(0, y);
    ctx.lineTo(image.width, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#a0ebd4';
  ctx.beginPath();
  ctx.arc(320, 150, 73, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#142336';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UV', 320, 165);
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function startLab() {
  const gl = canvas.getContext('webgl2');
  if (!gl) throw new Error('اجرای دمو به WebGL 2 نیاز دارد.');
  const program = gl.createProgram();
  const vertexShader = compile(gl, gl.VERTEX_SHADER, vertex);
  const fragmentShader = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }

  gl.useProgram(program);
  const position = gl.getAttribLocation(program, 'aPosition');
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -0.65, -0.48, 0.65, -0.48, 0, 0.68,
    -1, -1, 1, -1, -1, 1, 1, 1,
  ]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  createPoster(gl);
  gl.uniform1i(gl.getUniformLocation(program, 'uImage'), 0);
  const timeLocation = gl.getUniformLocation(program, 'uTime');
  const amountLocation = gl.getUniformLocation(program, 'uAmount');
  const posterLocation = gl.getUniformLocation(program, 'uPoster');
  const aspectLocation = gl.getUniformLocation(program, 'uAspect');

  let elapsed = 0;
  let previous = null;
  let frame = null;

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const poster = mode.value === 'poster';
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.045, 0.067, 0.11, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(timeLocation, elapsed);
    gl.uniform1f(amountLocation, Number(amount.value) / 100);
    gl.uniform1i(posterLocation, Number(poster));
    gl.uniform1f(aspectLocation, width / height);
    if (poster) gl.drawArrays(gl.TRIANGLE_STRIP, 3, 4);
    else gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now) {
    if (previous !== null) elapsed += (now - previous) / 1000;
    previous = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  run.addEventListener('click', () => {
    const playing = frame === null;
    if (playing) frame = requestAnimationFrame(tick);
    else {
      cancelAnimationFrame(frame);
      frame = null;
      previous = null;
    }
    run.setAttribute('aria-pressed', String(playing));
    run.textContent = playing ? 'توقف حرکت' : 'پخش حرکت';
  });
  mode.addEventListener('change', draw);
  amount.addEventListener('input', draw);
  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => {
    if (frame !== null) cancelAnimationFrame(frame);
    for (const control of [mode, amount, run]) control.disabled = true;
    status.textContent = 'اتصال به گرافیک قطع شد. برای اجرای دوباره صفحه را بازخوانی کن.';
  });
  draw();
}

try {
  startLab();
} catch (error) {
  status.textContent = 'دمو اجرا نشد. ' + error.message;
  for (const control of [mode, amount, run]) control.disabled = true;
}
