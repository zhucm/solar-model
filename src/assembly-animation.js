const batches = {
  1: ['柱脚底板', '立柱', '柱脚加劲肋'],
  2: ['斜梁', '坡向斜撑', '八字撑', '腰梁', '屋脊连接板'],
  3: ['檩条'],
  4: ['屋脊辅助梁', '天沟辅助梁', '天沟七字形方管托架', '3#水槽', '2#水槽', '屋脊水槽', '天沟', '1#水槽', '导水折片', '天沟端部封板'],
};

export function createAssemblyAnimation(stages) {
  const originals = new Map();
  for (const parts of Object.values(stages)) for (const mesh of parts) {
    originals.set(mesh, { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, visible: mesh.visible });
  }
  let entries = []; let started = 0; let duration = 0;
  const finish = () => {
    for (const { mesh, base } of entries) {
      mesh.position.set(base.x, base.y, base.z); mesh.visible = base.visible;
    }
    entries = [];
  };
  return {
    get running() { return entries.length > 0; },
    get duration() { return duration; },
    finish,
    start(stage, now) {
      finish();
      const parts = stages[stage] || [];
      started = now;
      const ranks = parts.map(mesh => {
        if (stage === 5) return (mesh.userData.side > 0 ? 3 : 0) + mesh.userData.row;
        return Math.max(0, batches[stage]?.indexOf(mesh.userData.type) ?? 0);
      });
      duration = Math.max(0, ...ranks) * 200 + 800;
      entries = parts.map((mesh, i) => {
        const p = mesh.userData;
        let dx = 0; let dy = 2; let dz = 0;
        if (p.type === '坡向斜撑') { dy = 0; dz = p.side * 2; }
        else if (p.type === '八字撑') { dy = 0; dx = -p.side * 2; }
        else if (p.type === '腰梁') { dy = 0; dz = Math.sign(p.z) * 2; }
        return { mesh, base: originals.get(mesh), delay: ranks[i] * 200, dx, dy, dz };
      });
      for (const { mesh, base, dx, dy, dz } of entries) {
        mesh.position.set(base.x + dx, base.y + dy, base.z + dz); mesh.visible = false;
      }
    },
    update(now) {
      if (!entries.length) return;
      const elapsed = now - started;
      if (elapsed >= duration) { finish(); return; }
      for (const { mesh, base, delay, dx, dy, dz } of entries) {
        const progress = Math.max(0, Math.min(1, (elapsed - delay) / 800));
        // Smoothstep settles at zero velocity without overshooting the target.
        const eased = progress * progress * (3 - 2 * progress);
        const remaining = 1 - eased;
        mesh.position.set(base.x + dx * remaining, base.y + dy * remaining, base.z + dz * remaining);
        mesh.visible = elapsed >= delay && base.visible;
      }
    },
  };
}
