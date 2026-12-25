// ================= CÔNG TẮC HÌNH ẢNH =================
// false: dùng hình khối đơn giản, KHÔNG cần thư mục assets (chạy được ngay).
// true : dùng hình Pixellab trong assets/sprites/<ten>/<huong>.png
const USE_SPRITES = false;

// ================= DỮ LIỆU =================
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const SPRITE_NAMES = ['kiem_si', 'xa_thu', 'phap_su', 'rong_bang', 'quai_thuong', 'quai_nhanh', 'quai_dan_dong'];
const PIXEL_SCALE = 2; // phóng đúng số nguyên lần để pixel luôn sắc nét

// Đường đi tạm của quái (sau này đọc từ map làm bằng Tiled)
const waypoints = [
  { x: 0, y: 180 }, { x: 300, y: 180 }, { x: 300, y: 420 }, { x: 560, y: 420 },
  { x: 560, y: 220 }, { x: 760, y: 220 }, { x: 760, y: 520 }, { x: 830, y: 520 }
];

// radius và color chỉ dùng khi USE_SPRITES = false
const MONSTER_TYPES = {
  quai_thuong: { hp: 60, speed: 70, radius: 20, color: 0x9b6bd6 },
  quai_nhanh: { hp: 35, speed: 130, radius: 15, color: 0xd66b9b },
  quai_dan_dong: { hp: 25, speed: 85, radius: 13, color: 0x8a8fa8 }
};

const TOWER_TYPES = {
  kiem_si: { range: 120, damage: 18, cooldown: 700, color: 0xffffff, body: 0xe8e8e8 },
  xa_thu: { range: 260, damage: 12, cooldown: 500, color: 0xff9a3c, body: 0xc4672a },
  phap_su: { range: 180, damage: 22, cooldown: 1100, color: 0x4de3ff, body: 0x2f9d6a }
};

const TOWER_SLOTS = [
  { x: 430, y: 300, type: 'kiem_si' },
  { x: 660, y: 330, type: 'xa_thu' },
  { x: 200, y: 290, type: 'phap_su' }
];

// Đổi góc di chuyển thành tên hướng (khớp với 8 hướng của Pixellab)
function dirFromAngle(rad) {
  const deg = Phaser.Math.RadToDeg(rad);
  const idx = Math.round(((deg + 360) % 360) / 45) % 8;
  return DIRS[idx];
}

// ================= MÀN CHƠI =================
class GameScene extends Phaser.Scene {
  preload() {
    if (!USE_SPRITES) return;
    for (const name of SPRITE_NAMES) {
      for (const d of DIRS) {
        this.load.image(`${name}_${d}`, `assets/sprites/${name}/${d}.png`);
      }
    }
  }

  create() {
    this.baseHp = 20;
    this.monsters = [];
    this.drawMap();
    this.hpGfx = this.add.graphics().setDepth(5000);
    this.rangeGfx = this.add.graphics().setDepth(4000);
    this.hud = this.add.text(16, 16, '', {
      fontFamily: 'Arial', fontSize: '24px', color: '#f2c14e',
      backgroundColor: '#10132a', padding: { x: 10, y: 6 }
    }).setDepth(6000);
    this.updateHud();
    this.createTowers();
    this.startWave();
  }

  drawMap() {
    const g = this.add.graphics().setDepth(0);
    const stroke = (w, color) => {
      g.lineStyle(w, color, 1);
      g.beginPath();
      g.moveTo(waypoints[0].x, waypoints[0].y);
      for (let i = 1; i < waypoints.length; i++) g.lineTo(waypoints[i].x, waypoints[i].y);
      g.strokePath();
    };
    stroke(84, 0xb88f55);
    stroke(72, 0xe0c288);
    const last = waypoints[waypoints.length - 1];
    g.fillStyle(0x3b4a86, 1);
    g.fillRect(last.x - 10, last.y - 40, 80, 80);
    this.add.text(last.x + 30, last.y, 'Căn cứ', {
      fontFamily: 'Arial', fontSize: '16px', color: '#f4efe3'
    }).setOrigin(0.5).setDepth(1);
  }

  createTowers() {
    this.towers = TOWER_SLOTS.map(s => {
      const def = TOWER_TYPES[s.type];
      this.add.ellipse(s.x, s.y + 38, 96, 30, 0x2a1a3a, 0.35).setDepth(s.y - 1);
      let sprite;
      if (USE_SPRITES) {
        sprite = this.add.image(s.x, s.y, `${s.type}_south`).setScale(PIXEL_SCALE);
      } else {
        sprite = this.add.circle(s.x, s.y, 30, def.body).setStrokeStyle(4, 0x10132a);
      }
      sprite.setDepth(s.y);
      const tower = { x: s.x, y: s.y, type: s.type, def, sprite, nextShot: 0 };
      sprite.setInteractive();
      sprite.on('pointerover', () => this.showRange(tower));
      sprite.on('pointerout', () => this.rangeGfx.clear());
      return tower;
    });
  }

  showRange(t) {
    const g = this.rangeGfx;
    g.clear();
    g.fillStyle(0xf2c14e, 0.12);
    g.fillCircle(t.x, t.y, t.def.range);
    g.lineStyle(2, 0xf2c14e, 0.8);
    g.strokeCircle(t.x, t.y, t.def.range);
  }

  startWave() {
    const order = ['quai_thuong', 'quai_thuong', 'quai_dan_dong', 'quai_dan_dong',
      'quai_nhanh', 'quai_thuong', 'quai_nhanh', 'quai_dan_dong'];
    order.forEach((type, i) => this.time.delayedCall(i * 900, () => this.spawn(type)));
  }

  spawn(type) {
    const def = MONSTER_TYPES[type];
    const start = waypoints[0];
    let sprite;
    if (USE_SPRITES) {
      sprite = this.add.image(start.x, start.y, `${type}_east`).setScale(PIXEL_SCALE);
    } else {
      sprite = this.add.circle(start.x, start.y, def.radius, def.color).setStrokeStyle(3, 0x10132a);
    }
    const shadow = this.add.ellipse(start.x, start.y, sprite.displayWidth * 0.6,
      sprite.displayWidth * 0.2, 0x000000, 0.3);
    this.monsters.push({
      type, sprite, shadow, x: start.x, y: start.y,
      hp: def.hp, maxHp: def.hp, speed: def.speed,
      target: 1, dir: 'east', phase: Math.random() * 6, progress: 0, alive: true
    });
  }

  update(time, delta) {
    const dt = delta / 1000;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const t = waypoints[m.target];
      const dx = t.x - m.x, dy = t.y - m.y;
      const dist = Math.hypot(dx, dy);
      const step = m.speed * dt;
      if (dist <= step) {
        m.x = t.x; m.y = t.y; m.target++;
        if (m.target >= waypoints.length) { this.reachBase(m); continue; }
      } else {
        m.x += (dx / dist) * step;
        m.y += (dy / dist) * step;
        const d = dirFromAngle(Math.atan2(dy, dx));
        if (d !== m.dir) {
          m.dir = d;
          if (USE_SPRITES) m.sprite.setTexture(`${m.type}_${d}`);
        }
      }
      const nt = waypoints[m.target];
      m.progress = m.target * 10000 - Phaser.Math.Distance.Between(m.x, m.y, nt.x, nt.y);
      const bob = Math.sin(time / 110 + m.phase) * 2; // nhún nhẹ, tạm thay cho animation đi
      m.sprite.setPosition(Math.round(m.x), Math.round(m.y + bob)).setDepth(m.y);
      m.shadow.setPosition(Math.round(m.x), Math.round(m.y + m.sprite.displayHeight * 0.35))
        .setDepth(m.y - 1);
    }
    this.updateTowers(time);
    this.drawHealthBars();
    this.monsters = this.monsters.filter(m => m.alive);
  }

  updateTowers(time) {
    for (const t of this.towers) {
      let best = null;
      for (const m of this.monsters) {
        if (!m.alive) continue;
        if (Phaser.Math.Distance.Between(t.x, t.y, m.x, m.y) <= t.def.range) {
          if (!best || m.progress > best.progress) best = m; // ưu tiên quái gần căn cứ nhất
        }
      }
      if (!best) continue;
      if (USE_SPRITES) {
        const d = dirFromAngle(Math.atan2(best.y - t.y, best.x - t.x));
        t.sprite.setTexture(`${t.type}_${d}`);
      }
      if (time >= t.nextShot) {
        t.nextShot = time + t.def.cooldown;
        this.shoot(t, best);
      }
    }
  }

  shoot(t, m) {
    const ball = this.add.circle(t.x, t.y - 20, 5, t.def.color).setDepth(3000);
    this.tweens.add({
      targets: ball, x: m.x, y: m.y, duration: 160,
      onComplete: () => { ball.destroy(); if (m.alive) this.hit(m, t.def.damage); }
    });
  }

  hit(m, dmg) {
    m.hp -= dmg;
    m.sprite.setAlpha(0.5); // nhấp nháy khi trúng đòn
    this.time.delayedCall(70, () => { if (m.sprite.active) m.sprite.setAlpha(1); });
    if (m.hp <= 0) this.kill(m);
  }

  kill(m) {
    m.alive = false;
    m.shadow.destroy();
    this.tweens.add({
      targets: m.sprite, alpha: 0, scale: m.sprite.scale * 0.4, duration: 220,
      onComplete: () => m.sprite.destroy()
    });
  }

  reachBase(m) {
    m.alive = false;
    m.sprite.destroy();
    m.shadow.destroy();
    this.baseHp = Math.max(0, this.baseHp - 1);
    this.updateHud();
    this.cameras.main.shake(120, 0.004);
  }

  drawHealthBars() {
    const g = this.hpGfx;
    g.clear();
    for (const m of this.monsters) {
      if (!m.alive || m.hp >= m.maxHp) continue;
      const w = 36, h = 5;
      const x = Math.round(m.x - w / 2);
      const y = Math.round(m.y - m.sprite.displayHeight * 0.55);
      g.fillStyle(0x10132a, 0.9);
      g.fillRect(x - 1, y - 1, w + 2, h + 2);
      g.fillStyle(0x4ade80, 1);
      g.fillRect(x, y, w * (m.hp / m.maxHp), h);
    }
  }

  updateHud() {
    this.hud.setText(`Máu căn cứ: ${this.baseHp}/20`);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#4f7d3a',
  pixelArt: true,
  scene: GameScene
});
