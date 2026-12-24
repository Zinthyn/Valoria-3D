import fs from 'fs';
import path from 'path';

const root = path.resolve('public/models');
if (!fs.existsSync(root)) {
  console.log('NOT FOUND: public/models — move your 6 folders into public\\models\\ first!');
  process.exit(1);
}

function walk(dir) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(full));
    else if (e.name.toLowerCase().endsWith('.glb')) out.push(full);
  }
  return out.sort();
}

for (const file of walk(root)) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  const mb = (fs.statSync(file).size / 1048576).toFixed(1);
  try {
    const fd = fs.openSync(file, 'r');
    const hdr = Buffer.alloc(20);
    fs.readSync(fd, hdr, 0, 20, 0);
    const jlen = hdr.readUInt32LE(12);
    const jbuf = Buffer.alloc(jlen);
    fs.readSync(fd, jbuf, 0, jlen, 20);
    fs.closeSync(fd);
    const g = JSON.parse(jbuf.toString('utf8'));
    const accs = g.accessors || [];
    let tris = 0;
    for (const m of g.meshes || [])
      for (const p of m.primitives || [])
        if (p.indices !== undefined && accs[p.indices]) tris += Math.floor(accs[p.indices].count / 3);
    const skins = (g.skins || []).map(s => (s.joints || []).length);
    const anims = (g.animations || []).map(a => a.name || 'anim');
    console.log(`${rel} \vert{}${mb}MB | tris:${tris} \vert{} bones:${skins.join(',') || 0} | anims:[${anims.join(', ')}]`); } catch (err) { console.log(`${rel} | ${mb}MB \vert{} ERR:${err.message}`);
  }
}
