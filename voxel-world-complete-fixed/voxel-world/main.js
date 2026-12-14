/**
 * main.js
 * 역할: 복셀 월드 생성, 플레이어 조작, 블록 편집, 생존 시스템과 화면 갱신을 담당한다.
 * 사용처: index.html에서 Three.js 다음에 불러온다.
 */

// ===== 1. 설정 =====
// [NEW] 게임의 주요 수치는 이곳에서 조절한다.
const CONFIG = {
  CHUNK_SIZE: 16,              // 청크 한 변의 블록 수
  RENDER_DISTANCE: 2,          // 플레이어 주변에 유지할 청크 거리
  MAX_TERRAIN_HEIGHT: 15,      // 지형의 최대 높이
  TERRAIN_BASE_HEIGHT: 5,      // 기본 지면 높이
  TERRAIN_SCALE: 0.035,        // 값이 작을수록 완만한 지형이 만들어진다
  PLAYER_SPEED: 5.2,           // 초당 이동 거리
  GRAVITY: 22,                 // 초당 중력 가속도
  JUMP_POWER: 8.2,              // 점프 시작 속도
  PLAYER_RADIUS: 0.31,         // 플레이어 충돌 반지름
  PLAYER_HEIGHT: 1.8,           // 플레이어 충돌 높이
  EYE_HEIGHT: 1.58,            // 카메라가 위치할 눈높이
  REACH_DISTANCE: 5,           // 블록 조작 가능 거리
  ZOMBIE_COUNT: 5,              // 동시에 유지할 좀비 수
  ZOMBIE_SPEED: 1.35,           // 좀비 이동 속도
  ZOMBIE_HIT_DISTANCE: 0.9,    // 피해를 주는 거리
  ZOMBIE_DAMAGE: 10,            // 한 번 접촉했을 때 피해량
  INVINCIBLE_SECONDS: 1,       // 피해 후 무적 시간
  PLAYER_MAX_HEALTH: 100,      // 최대 체력
  DAY_LENGTH_SECONDS: 360,     // 낮과 밤이 한 바퀴 도는 시간
  PARTICLE_COUNT: 7,           // 블록 파괴 파편 수
  PARTICLE_LIFE_SECONDS: 0.85, // 파편이 사라질 때까지 걸리는 시간
  STORAGE_KEY: 'voxelWorld:changedBlocks:v1',
  PLAYER_START_X: 0,
  PLAYER_START_Z: 0,
};

// ===== 2. HTML 요소와 기본 상태 =====
const gameContainer = document.getElementById('game-container');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const startButton = document.getElementById('start-button');
const restartButton = document.getElementById('restart-button');
const healthBarFill = document.getElementById('health-bar-fill');
const healthValue = document.getElementById('health-value');
const timeLabel = document.getElementById('time-label');
const positionLabel = document.getElementById('position-label');
const pauseNote = document.getElementById('pause-note');
const toast = document.getElementById('toast');
const inventorySlots = [...document.querySelectorAll('.inventory-slot')];

// 모든 게임 상태를 한 객체에 모아 관리한다.
const state = {
  isRunning: false,
  isGameOver: false,
  isOnGround: false,
  verticalVelocity: 0,
  health: CONFIG.PLAYER_MAX_HEALTH,
  invincibleTimer: 0,
  selectedSlot: 0,
  daySeconds: 0,
  dayCount: 1,
  lastTime: 0,
  toastTimer: 0,
  keys: {},
  chunks: new Map(),
  changedBlocks: new Map(),
  zombies: [],
  particles: [],
  currentChunkKey: '',
};

// ===== 3. Three.js 장면 준비 =====
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc5e6);
scene.fog = new THREE.Fog(0x8fc5e6, 28, 78);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 180);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
gameContainer.appendChild(renderer.domElement);

const hemisphereLight = new THREE.HemisphereLight(0xd9efff, 0x586747, 1.55);
scene.add(hemisphereLight);
const sunLight = new THREE.DirectionalLight(0xfff0d4, 2.1);
sunLight.position.set(-35, 55, 25);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -35;
sunLight.shadow.camera.right = 35;
sunLight.shadow.camera.top = 35;
sunLight.shadow.camera.bottom = -35;
scene.add(sunLight);

const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
const raycaster = new THREE.Raycaster();
raycaster.far = CONFIG.REACH_DISTANCE;
const centerScreen = new THREE.Vector2(0, 0);
const clock = new THREE.Clock();
const worldGroup = new THREE.Group();
scene.add(worldGroup);

// ===== 4. 직접 만드는 픽셀 텍스처 =====
// [NEW] 외부 이미지 파일 없이 Canvas로 작은 픽셀 무늬를 만들어 사용한다.
function createPixelTexture(baseColor, detailColors, pattern = 'noise') {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  context.fillStyle = baseColor;
  context.fillRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const randomValue = (x * 17 + y * 31 + x * y * 7) % 19;
      if (randomValue < 5) {
        context.fillStyle = detailColors[randomValue % detailColors.length];
        context.fillRect(x, y, 1, 1);
      }
    }
  }
  if (pattern === 'brick') {
    context.fillStyle = '#d9a18a';
    for (let y = 0; y < 16; y += 4) {
      context.fillRect(0, y, 16, 1);
      const offset = (y / 4) % 2 === 0 ? 0 : 4;
      for (let x = offset; x < 16; x += 8) context.fillRect(x, y, 1, 4);
    }
  }
  if (pattern === 'wood') {
    context.fillStyle = '#d0a06b';
    for (let x = 3; x < 16; x += 5) context.fillRect(x, 0, 1, 16);
  }
  if (pattern === 'rings') {
    context.strokeStyle = '#b98754';
    context.strokeRect(3, 3, 10, 10);
    context.strokeRect(6, 6, 4, 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const textures = {
  grassTop: createPixelTexture('#6eaa4c', ['#82bd5b', '#568d3e', '#9acb69']),
  grassSide: createPixelTexture('#8b6846', ['#a17a50', '#79563a', '#6eaa4c']),
  dirt: createPixelTexture('#8b6846', ['#a17a50', '#79563a', '#a17a50']),
  stone: createPixelTexture('#858d91', ['#a4aaab', '#6e777b', '#737d80']),
  woodSide: createPixelTexture('#8a5b34', ['#a8794c', '#684326'], 'wood'),
  woodTop: createPixelTexture('#a8794c', ['#684326', '#c2925e'], 'rings'),
  brick: createPixelTexture('#a85f4d', ['#c77c65', '#874839'], 'brick'),
  snow: createPixelTexture('#e5f0f2', ['#ffffff', '#c9dce2', '#d8e7eb']),
};

const material = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: 1, ...extra });
const materials = {
  grass: [material(textures.grassSide), material(textures.grassSide), material(textures.grassTop), material(textures.dirt), material(textures.grassSide), material(textures.grassSide)],
  dirt: material(textures.dirt),
  stone: material(textures.stone),
  wood: [material(textures.woodSide), material(textures.woodSide), material(textures.woodTop), material(textures.woodTop), material(textures.woodSide), material(textures.woodSide)],
  brick: material(textures.brick),
  snow: material(textures.snow),
};
const blockTypes = ['grass', 'wood', 'stone', 'brick'];

// ===== 5. 좌표와 지형 계산 =====
// 음수 좌표에서도 청크가 올바르게 계산되도록 floor를 사용한다.
function getChunkCoordinates(x, z) {
  const chunkX = Math.floor(x / CONFIG.CHUNK_SIZE);
  const chunkZ = Math.floor(z / CONFIG.CHUNK_SIZE);
  return { chunkX, chunkZ, key: `${chunkX},${chunkZ}` };
}

// 좌표를 청크 내부 좌표와 키로 변환하는 유일한 함수다.
function getBlockAddress(x, y, z) {
  const { chunkX, chunkZ, key } = getChunkCoordinates(x, z);
  const localX = x - chunkX * CONFIG.CHUNK_SIZE;
  const localZ = z - chunkZ * CONFIG.CHUNK_SIZE;
  return { chunkX, chunkZ, chunkKey: key, localX, localZ, blockKey: `${x},${y},${z}` };
}

function getHash(x, z) {
  const value = Math.sin(x * 127.1 + z * 311.7 + 19.19) * 43758.5453;
  return value - Math.floor(value);
}

// [NEW] 여러 크기의 부드러운 파동을 섞어 산과 계곡을 만든다.
function getTerrainHeight(x, z) {
  const scale = CONFIG.TERRAIN_SCALE;
  const broad = Math.sin(x * scale) * 3.4 + Math.cos(z * scale * 0.83) * 3.1;
  const detail = Math.sin((x + z) * scale * 2.1) * 1.4 + Math.cos((x - z) * scale * 1.7) * 1.1;
  const hills = Math.sin(x * scale * 0.48 + z * scale * 0.37) * 2.2;
  return Math.max(2, Math.min(CONFIG.MAX_TERRAIN_HEIGHT, Math.floor(CONFIG.TERRAIN_BASE_HEIGHT + broad + detail + hills)));
}

function getBlock(x, y, z) {
  if (y < 0) return 'stone';
  const address = getBlockAddress(x, y, z);
  const chunk = state.chunks.get(address.chunkKey);
  return chunk ? (chunk.blocks.get(address.blockKey) || null) : null;
}

function setBlock(x, y, z, type) {
  const address = getBlockAddress(x, y, z);
  let chunk = state.chunks.get(address.chunkKey);
  if (!chunk) chunk = createChunk(address.chunkX, address.chunkZ);
  if (type) chunk.blocks.set(address.blockKey, type);
  else chunk.blocks.delete(address.blockKey);
  state.changedBlocks.set(address.blockKey, type || null);
  rebuildChunk(chunk);
  saveChangedBlocks();
}

// ===== 6. 청크 생성과 InstancedMesh =====
function createChunk(chunkX, chunkZ) {
  const chunk = { chunkX, chunkZ, key: `${chunkX},${chunkZ}`, blocks: new Map(), meshes: [] };
  const startX = chunkX * CONFIG.CHUNK_SIZE;
  const startZ = chunkZ * CONFIG.CHUNK_SIZE;

  for (let localX = 0; localX < CONFIG.CHUNK_SIZE; localX += 1) {
    for (let localZ = 0; localZ < CONFIG.CHUNK_SIZE; localZ += 1) {
      const x = startX + localX;
      const z = startZ + localZ;
      const height = getTerrainHeight(x, z);
      for (let y = 0; y <= height; y += 1) {
        let type = 'stone';
        if (y === height) type = height >= CONFIG.MAX_TERRAIN_HEIGHT - 2 ? 'snow' : 'grass';
        else if (y >= height - 3) type = 'dirt';
        chunk.blocks.set(`${x},${y},${z}`, type);
      }
      // 일정 간격으로 나무를 심되 시작 지점 주변은 비워 둔다.
      const treeChance = getHash(x, z);
      const isNearSpawn = Math.abs(x) < 5 && Math.abs(z) < 5;
      if (!isNearSpawn && treeChance > 0.986 && height < CONFIG.MAX_TERRAIN_HEIGHT - 3) {
        for (let trunkY = 1; trunkY <= 3; trunkY += 1) chunk.blocks.set(`${x},${height + trunkY},${z}`, 'wood');
        for (let leafX = -2; leafX <= 2; leafX += 1) {
          for (let leafZ = -2; leafZ <= 2; leafZ += 1) {
            for (let leafY = 2; leafY <= 4; leafY += 1) {
              if (Math.abs(leafX) + Math.abs(leafZ) + Math.abs(leafY - 3) < 5) {
                const leafKey = `${x + leafX},${height + leafY},${z + leafZ}`;
                if (!chunk.blocks.has(leafKey)) chunk.blocks.set(leafKey, 'grass');
              }
            }
          }
        }
      }
    }
  }

  // 저장된 변경 사항을 기본 지형 위에 적용한다.
  for (const [blockKey, type] of state.changedBlocks) {
    const [x, y, z] = blockKey.split(',').map(Number);
    const address = getBlockAddress(x, y, z);
    if (address.chunkKey !== chunk.key) continue;
    if (type) chunk.blocks.set(blockKey, type);
    else chunk.blocks.delete(blockKey);
  }

  state.chunks.set(chunk.key, chunk);
  rebuildChunk(chunk);
  return chunk;
}

function rebuildChunk(chunk) {
  // 이전 청크 메시지를 먼저 장면에서 제거하고 GPU 메모리도 해제한다.
  for (const mesh of chunk.meshes) {
    worldGroup.remove(mesh);
    mesh.dispose?.();
  }
  chunk.meshes = [];
  const blocksByType = new Map();
  for (const [blockKey, type] of chunk.blocks) {
    if (!blocksByType.has(type)) blocksByType.set(type, []);
    blocksByType.get(type).push(blockKey);
  }

  // PERF: 블록을 하나씩 Mesh로 만들지 않고 종류별 InstancedMesh로 묶어 그린다.
  for (const [type, blockKeys] of blocksByType) {
    const mesh = new THREE.InstancedMesh(blockGeometry, materials[type] || materials.dirt, blockKeys.length);
    const dummy = new THREE.Object3D();
    const blockPositions = [];
    blockKeys.forEach((blockKey, index) => {
      const [x, y, z] = blockKey.split(',').map(Number);
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      blockPositions.push(blockKey);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.userData = { chunkKey: chunk.key, type, blockPositions };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    chunk.meshes.push(mesh);
  }
}

function updateChunks() {
  const playerBlockX = Math.floor(player.position.x);
  const playerBlockZ = Math.floor(player.position.z);
  const { chunkX, chunkZ, key } = getChunkCoordinates(playerBlockX, playerBlockZ);
  state.currentChunkKey = key;

  for (let offsetX = -CONFIG.RENDER_DISTANCE; offsetX <= CONFIG.RENDER_DISTANCE; offsetX += 1) {
    for (let offsetZ = -CONFIG.RENDER_DISTANCE; offsetZ <= CONFIG.RENDER_DISTANCE; offsetZ += 1) {
      const nextX = chunkX + offsetX;
      const nextZ = chunkZ + offsetZ;
      const nextKey = `${nextX},${nextZ}`;
      if (!state.chunks.has(nextKey)) createChunk(nextX, nextZ);
    }
  }

  // 멀어진 청크는 장면과 메모리에서 제거한다.
  for (const [chunkKey, chunk] of state.chunks) {
    const [oldX, oldZ] = chunkKey.split(',').map(Number);
    if (Math.abs(oldX - chunkX) > CONFIG.RENDER_DISTANCE + 1 || Math.abs(oldZ - chunkZ) > CONFIG.RENDER_DISTANCE + 1) {
      chunk.meshes.forEach((mesh) => worldGroup.remove(mesh));
      state.chunks.delete(chunkKey);
    }
  }
}

// ===== 7. 저장과 불러오기 =====
function loadChangedBlocks() {
  try {
    const savedText = localStorage.getItem(CONFIG.STORAGE_KEY);
    if (!savedText) return;
    const savedData = JSON.parse(savedText);
    if (!savedData || typeof savedData !== 'object' || Array.isArray(savedData)) throw new Error('저장 형식이 올바르지 않습니다.');
    for (const [blockKey, type] of Object.entries(savedData)) {
      if (!/^-?\d+,-?\d+,-?\d+$/.test(blockKey)) continue;
      if (type === null || ['grass', 'dirt', 'stone', 'wood', 'brick', 'snow'].includes(type)) {
        state.changedBlocks.set(blockKey, type);
      }
    }
  } catch (error) {
    console.warn('저장 데이터를 읽지 못해 새 월드로 시작합니다:', error);
    showToast('저장 데이터를 읽지 못해 새 월드로 시작합니다.');
  }
}

function saveChangedBlocks() {
  try {
    const saveObject = Object.fromEntries(state.changedBlocks);
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(saveObject));
  } catch (error) {
    console.warn('월드 저장에 실패했습니다:', error);
    showToast('저장 공간이 부족해 변경 사항을 저장하지 못했습니다.');
  }
}

function resetWorld() {
  const shouldReset = window.confirm('저장된 월드 변경 사항을 모두 지우고 새로 시작할까요?');
  if (!shouldReset) return;
  localStorage.removeItem(CONFIG.STORAGE_KEY);
  window.location.reload();
}

// ===== 8. 플레이어와 충돌 =====
const player = {
  position: new THREE.Vector3(CONFIG.PLAYER_START_X, 12, CONFIG.PLAYER_START_Z),
  velocity: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
};

function isSolidAt(x, y, z) {
  return Boolean(getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
}

function canOccupy(position) {
  const radius = CONFIG.PLAYER_RADIUS;
  const minX = Math.floor(position.x - radius);
  const maxX = Math.floor(position.x + radius);
  const minY = Math.floor(position.y + 0.5001);
  const maxY = Math.floor(position.y + CONFIG.PLAYER_HEIGHT - 0.5001);
  const minZ = Math.floor(position.z - radius);
  const maxZ = Math.floor(position.z + radius);
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        if (isSolidAt(x, y, z)) return false;
      }
    }
  }
  return true;
}

function movePlayer(deltaX, deltaZ) {
  const nextX = player.position.clone();
  nextX.x += deltaX;
  if (canOccupy(nextX)) player.position.x = nextX.x;
  const nextZ = player.position.clone();
  nextZ.z += deltaZ;
  if (canOccupy(nextZ)) player.position.z = nextZ.z;
}

function updatePlayer(deltaSeconds) {
  const forwardInput = Number(state.keys.KeyW || state.keys.ArrowUp) - Number(state.keys.KeyS || state.keys.ArrowDown);
  const sideInput = Number(state.keys.KeyD || state.keys.ArrowRight) - Number(state.keys.KeyA || state.keys.ArrowLeft);
  const inputLength = Math.hypot(forwardInput, sideInput) || 1;
  const forward = forwardInput / inputLength;
  const side = sideInput / inputLength;
  const moveX = (-Math.sin(player.yaw) * forward + Math.cos(player.yaw) * side) * CONFIG.PLAYER_SPEED * deltaSeconds;
  const moveZ = (-Math.cos(player.yaw) * forward - Math.sin(player.yaw) * side) * CONFIG.PLAYER_SPEED * deltaSeconds;
  movePlayer(moveX, moveZ);

  // 작은 시간 단위로 나눠 처리해 빠른 낙하에서도 바닥을 통과하지 않게 한다.
  const steps = Math.max(1, Math.ceil(deltaSeconds / 0.012));
  const stepTime = deltaSeconds / steps;
  for (let step = 0; step < steps; step += 1) {
    player.velocity.y -= CONFIG.GRAVITY * stepTime;
    const nextPosition = player.position.clone();
    nextPosition.y += player.velocity.y * stepTime;
    if (canOccupy(nextPosition)) {
      player.position.y = nextPosition.y;
      state.isOnGround = false;
    } else {
      if (player.velocity.y < 0) state.isOnGround = true;
      player.velocity.y = 0;
    }
  }

  // 카메라는 플레이어의 눈높이에 위치한다.
  camera.position.set(player.position.x, player.position.y + CONFIG.EYE_HEIGHT, player.position.z);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  if (player.position.y < -15) {
    player.position.set(CONFIG.PLAYER_START_X, getTerrainHeight(0, 0) + 3, CONFIG.PLAYER_START_Z);
    player.velocity.set(0, 0, 0);
  }
}

// ===== 9. 블록 조준, 설치, 파괴 =====
function getTargetBlock() {
  raycaster.setFromCamera(centerScreen, camera);
  const blockMeshes = [];
  state.chunks.forEach((chunk) => blockMeshes.push(...chunk.meshes));
  const intersections = raycaster.intersectObjects(blockMeshes, false);
  if (intersections.length === 0) return null;
  const hit = intersections[0];
  const blockKey = hit.object.userData.blockPositions[hit.instanceId];
  if (!blockKey) return null;
  const [x, y, z] = blockKey.split(',').map(Number);
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).round();
  return { x, y, z, normal, type: getBlock(x, y, z) };
}

function handleBlockAction(event) {
  if (!state.isRunning || state.isGameOver || document.pointerLockElement !== renderer.domElement) return;
  const target = getTargetBlock();
  if (!target) return;
  if (event.button === 0) {
    createBlockParticles(target.x, target.y, target.z, target.type);
    setBlock(target.x, target.y, target.z, null);
  }
  if (event.button === 2) {
    const placeX = target.x + target.normal.x;
    const placeY = target.y + target.normal.y;
    const placeZ = target.z + target.normal.z;
    const selectedType = blockTypes[state.selectedSlot];
    const blockCenter = new THREE.Vector3(placeX, placeY, placeZ);
    const playerCenter = new THREE.Vector3(player.position.x, player.position.y + CONFIG.PLAYER_HEIGHT / 2, player.position.z);
    if (blockCenter.distanceTo(playerCenter) < 1.25) {
      showToast('플레이어와 겹치는 위치에는 설치할 수 없습니다.');
      return;
    }
    if (!getBlock(placeX, placeY, placeZ)) setBlock(placeX, placeY, placeZ, selectedType);
  }
}

// ===== 10. 블록 파괴 파티클 =====
function getBlockColor(type) {
  const colors = { grass: 0x75a94f, dirt: 0x8b6846, stone: 0x858d91, wood: 0x94643e, brick: 0xa85f4d, snow: 0xe5f0f2 };
  return colors[type] || 0x8b6846;
}

function createBlockParticles(x, y, z, type) {
  const particleMaterial = new THREE.MeshBasicMaterial({ color: getBlockColor(type) });
  for (let index = 0; index < CONFIG.PARTICLE_COUNT; index += 1) {
    const particle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), particleMaterial.clone());
    particle.position.set(x + (Math.random() - 0.5) * 0.7, y + (Math.random() - 0.5) * 0.7, z + (Math.random() - 0.5) * 0.7);
    scene.add(particle);
    state.particles.push({ mesh: particle, velocity: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4), life: CONFIG.PARTICLE_LIFE_SECONDS });
  }
}

function updateParticles(deltaSeconds) {
  state.particles = state.particles.filter((particle) => {
    particle.life -= deltaSeconds;
    particle.velocity.y -= CONFIG.GRAVITY * deltaSeconds * 0.45;
    particle.mesh.position.addScaledVector(particle.velocity, deltaSeconds);
    particle.mesh.rotation.x += deltaSeconds * 4;
    particle.mesh.rotation.z += deltaSeconds * 3;
    if (particle.life <= 0) {
      scene.remove(particle.mesh);
      particle.mesh.geometry.dispose();
      particle.mesh.material.dispose();
      return false;
    }
    return true;
  });
}

// ===== 11. 인벤토리 =====
function selectInventory(slotIndex) {
  if (slotIndex < 0 || slotIndex >= blockTypes.length) return;
  state.selectedSlot = slotIndex;
  inventorySlots.forEach((slot, index) => slot.classList.toggle('is-selected', index === slotIndex));
}

inventorySlots.forEach((slot) => {
  slot.addEventListener('click', () => selectInventory(Number(slot.dataset.slot)));
});

// ===== 12. 좀비 생성과 추격 =====
function createZombie(x, z) {
  const zombie = new THREE.Group();
  const skinMaterial = new THREE.MeshStandardMaterial({ color: 0x668d65, roughness: 1 });
  const shirtMaterial = new THREE.MeshStandardMaterial({ color: 0x425e54, roughness: 1 });
  const legMaterial = new THREE.MeshStandardMaterial({ color: 0x394b48, roughness: 1 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.36), shirtMaterial);
  body.position.y = 1.05;
  body.castShadow = true;
  zombie.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.42), skinMaterial);
  head.position.y = 1.72;
  head.castShadow = true;
  zombie.add(head);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.2), skinMaterial);
  leftArm.position.set(-0.42, 1.13, -0.08);
  leftArm.rotation.x = -0.5;
  zombie.add(leftArm);
  const rightArm = leftArm.clone();
  rightArm.position.x = 0.42;
  zombie.add(rightArm);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.55, 0.25), legMaterial);
  leftLeg.position.set(-0.17, 0.28, 0);
  zombie.add(leftLeg);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.17;
  zombie.add(rightLeg);
  zombie.position.set(x, getTerrainHeight(Math.floor(x), Math.floor(z)) + 0.5, z);
  zombie.userData = { velocityY: 0, limbs: [leftArm, rightArm, leftLeg, rightLeg], phase: Math.random() * 6 };
  scene.add(zombie);
  state.zombies.push(zombie);
}

function spawnZombies() {
  for (let index = 0; index < CONFIG.ZOMBIE_COUNT; index += 1) {
    const angle = (Math.PI * 2 * index) / CONFIG.ZOMBIE_COUNT + Math.random();
    const distance = 12 + Math.random() * 12;
    createZombie(Math.cos(angle) * distance, Math.sin(angle) * distance);
  }
}

function updateZombies(deltaSeconds, elapsedSeconds) {
  state.zombies.forEach((zombie) => {
    const directionX = player.position.x - zombie.position.x;
    const directionZ = player.position.z - zombie.position.z;
    const distance = Math.hypot(directionX, directionZ) || 1;
    zombie.rotation.y = Math.atan2(directionX, directionZ);
    if (distance > CONFIG.ZOMBIE_HIT_DISTANCE) {
      zombie.position.x += (directionX / distance) * CONFIG.ZOMBIE_SPEED * deltaSeconds;
      zombie.position.z += (directionZ / distance) * CONFIG.ZOMBIE_SPEED * deltaSeconds;
    }
    const groundHeight = getTerrainHeight(Math.floor(zombie.position.x), Math.floor(zombie.position.z)) + 0.5;
    zombie.position.y = THREE.MathUtils.damp(zombie.position.y, groundHeight, 8, deltaSeconds);
    zombie.userData.limbs.forEach((limb, index) => {
      limb.rotation.x = Math.sin(elapsedSeconds * 5 + zombie.userData.phase + index) * 0.32;
    });
    if (distance < CONFIG.ZOMBIE_HIT_DISTANCE && state.invincibleTimer <= 0) damagePlayer();
  });
}

function damagePlayer() {
  state.health = Math.max(0, state.health - CONFIG.ZOMBIE_DAMAGE);
  state.invincibleTimer = CONFIG.INVINCIBLE_SECONDS;
  updateHealthHud();
  showToast(`좀비에게 공격받았습니다! -${CONFIG.ZOMBIE_DAMAGE}`);
  if (state.health <= 0) endGame();
}

// ===== 13. 체력과 게임 오버 =====
function updateHealthHud() {
  const healthPercent = (state.health / CONFIG.PLAYER_MAX_HEALTH) * 100;
  healthBarFill.style.width = `${healthPercent}%`;
  healthValue.textContent = `${state.health} / ${CONFIG.PLAYER_MAX_HEALTH}`;
}

function endGame() {
  state.isGameOver = true;
  state.isRunning = false;
  if (document.pointerLockElement) document.exitPointerLock();
  gameOverScreen.classList.remove('is-hidden');
}

function restartGame() {
  state.health = CONFIG.PLAYER_MAX_HEALTH;
  state.invincibleTimer = 0;
  state.isGameOver = false;
  state.isRunning = true;
  player.position.set(0, getTerrainHeight(0, 0) + 3, 0);
  player.velocity.set(0, 0, 0);
  state.zombies.forEach((zombie) => {
    scene.remove(zombie);
    zombie.traverse((object) => {
      if (object.isMesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
  });
  state.zombies = [];
  spawnZombies();
  updateHealthHud();
  gameOverScreen.classList.add('is-hidden');
  renderer.domElement.requestPointerLock();
}

// ===== 14. 낮과 밤 =====
function updateDayNight(deltaSeconds) {
  state.daySeconds += deltaSeconds;
  if (state.daySeconds >= CONFIG.DAY_LENGTH_SECONDS) {
    state.daySeconds = 0;
    state.dayCount += 1;
  }
  const progress = state.daySeconds / CONFIG.DAY_LENGTH_SECONDS;
  const daylight = Math.max(0.12, Math.sin(progress * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5);
  const skyColor = new THREE.Color().setHSL(0.56, 0.42, 0.18 + daylight * 0.48);
  const fogColor = new THREE.Color().setHSL(0.56, 0.3, 0.17 + daylight * 0.43);
  scene.background.copy(skyColor);
  scene.fog.color.copy(fogColor);
  hemisphereLight.intensity = 0.35 + daylight * 1.3;
  sunLight.intensity = 0.18 + daylight * 2.1;
  sunLight.position.set(Math.cos(progress * Math.PI * 2) * 45, 8 + daylight * 55, Math.sin(progress * Math.PI * 2) * 45);
  const totalMinutes = Math.floor((progress * 24 * 60 + 8 * 60) % (24 * 60));
  const hours = Math.floor(totalMinutes / 60).toString().padStart(2, '0');
  const minutes = (totalMinutes % 60).toString().padStart(2, '0');
  timeLabel.textContent = `DAY ${state.dayCount} · ${hours}:${minutes}`;
}

// ===== 15. 화면 메시지와 입력 =====
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  state.toastTimer = 2.2;
}

function updateToast(deltaSeconds) {
  if (state.toastTimer <= 0) return;
  state.toastTimer -= deltaSeconds;
  if (state.toastTimer <= 0) toast.classList.remove('is-visible');
}

function handleMouseMove(event) {
  if (document.pointerLockElement !== renderer.domElement || !state.isRunning) return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch -= event.movementY * 0.0022;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -Math.PI / 2 + 0.04, Math.PI / 2 - 0.04);
}

function handleKeyDown(event) {
  state.keys[event.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  if (event.code.startsWith('Digit')) selectInventory(Number(event.code.slice(5)) - 1);
  if (event.code === 'Space' && state.isOnGround && state.isRunning) {
    player.velocity.y = CONFIG.JUMP_POWER;
    state.isOnGround = false;
  }
  if (event.code === 'KeyR' && state.isRunning) resetWorld();
}

function handleKeyUp(event) {
  state.keys[event.code] = false;
}

function handlePointerLockChange() {
  const isLocked = document.pointerLockElement === renderer.domElement;
  if (state.isRunning && !state.isGameOver) pauseNote.classList.toggle('is-hidden', isLocked);
}

startButton.addEventListener('click', () => {
  state.isRunning = true;
  startScreen.classList.add('is-hidden');
  renderer.domElement.requestPointerLock();
});
restartButton.addEventListener('click', restartGame);
renderer.domElement.addEventListener('click', () => {
  if (state.isRunning && !state.isGameOver && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock();
});
renderer.domElement.addEventListener('mousedown', handleBlockAction);
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
document.addEventListener('mousemove', handleMouseMove);
document.addEventListener('keydown', handleKeyDown);
document.addEventListener('keyup', handleKeyUp);
document.addEventListener('pointerlockchange', handlePointerLockChange);
window.addEventListener('blur', () => { state.keys = {}; });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ===== 16. 메인 게임 루프 =====
function updateHud() {
  positionLabel.textContent = `${Math.floor(player.position.x)}, ${Math.floor(player.position.z)}`;
}

function animate() {
  requestAnimationFrame(animate);
  const deltaSeconds = Math.min(clock.getDelta(), 0.05);
  const elapsedSeconds = clock.elapsedTime;

  if (state.isRunning && !state.isGameOver) {
    state.invincibleTimer = Math.max(0, state.invincibleTimer - deltaSeconds);
    updatePlayer(deltaSeconds);
    updateChunks();
    updateZombies(deltaSeconds, elapsedSeconds);
    updateDayNight(deltaSeconds);
    updateParticles(deltaSeconds);
    updateToast(deltaSeconds);
    updateHud();
  } else {
    updateParticles(deltaSeconds);
    updateToast(deltaSeconds);
  }
  renderer.render(scene, camera);
}

// ===== 17. 처음 실행 =====
function initGame() {
  loadChangedBlocks();
  updateChunks();
  player.position.y = getTerrainHeight(0, 0) + 3;
  camera.position.set(player.position.x, player.position.y + CONFIG.EYE_HEIGHT, player.position.z);
  spawnZombies();
  updateHealthHud();
  updateDayNight(0);
  selectInventory(0);
  animate();
}

initGame();
