// 前端结构化简历工具：与后端 backend/services/profile.js 保持同一套字段约定
// 保证模板渲染不会因为缺字段而报错

export const emptyProfile = () => ({
  basics: { name: '', phone: '', email: '', city: '', website: '', targetJob: '' },
  education: [],
  experience: [],
  projects: [],
  skills: [],
  certificates: [],
  selfEval: '',
})

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v))

function normalizeEntry(item, fields, hasBullets) {
  const out = {}
  for (const f of fields) out[f] = str(item?.[f])
  if (hasBullets) {
    out.bullets = Array.isArray(item?.bullets)
      ? item.bullets.map(str).filter((b) => b.trim())
      : str(item?.bullets).split(/\n+/).map((s) => s.trim()).filter(Boolean)
  }
  return out
}

export function normalizeProfile(input) {
  const p = input && typeof input === 'object' ? input : {}
  const base = emptyProfile()
  const b = p.basics && typeof p.basics === 'object' ? p.basics : {}
  base.basics = {
    name: str(b.name),
    phone: str(b.phone),
    email: str(b.email),
    city: str(b.city),
    website: str(b.website),
    targetJob: str(b.targetJob),
  }
  base.education = (Array.isArray(p.education) ? p.education : [])
    .map((e) => normalizeEntry(e, ['school', 'degree', 'major', 'period', 'detail'], false))
  base.experience = (Array.isArray(p.experience) ? p.experience : [])
    .map((e) => normalizeEntry(e, ['org', 'role', 'period'], true))
  base.projects = (Array.isArray(p.projects) ? p.projects : [])
    .map((e) => normalizeEntry(e, ['name', 'role', 'period'], true))
  base.skills = (Array.isArray(p.skills) ? p.skills : str(p.skills).split(/[、,，\n]+/))
    .map(str).map((s) => s.trim()).filter(Boolean)
  base.certificates = (Array.isArray(p.certificates) ? p.certificates : str(p.certificates).split(/\n+/))
    .map(str).map((s) => s.trim()).filter(Boolean)
  base.selfEval = str(p.selfEval)
  return base
}

// 估算正文长度（用于"是否超出一页"提示）
export function profileChars(profile) {
  const p = normalizeProfile(profile)
  let n = p.selfEval.length
  for (const e of p.education) n += e.school.length + e.major.length + e.degree.length + e.detail.length
  for (const list of [p.experience, p.projects]) {
    for (const e of list) n += (e.org || e.name || '').length + e.role.length + e.bullets.join('').length
  }
  n += p.skills.join('').length + p.certificates.join('').length
  return n
}

export const TEMPLATES = [
  { id: 'classic', name: '经典单栏', desc: '最通用，适合校招与体制内岗位' },
  { id: 'modern', name: '现代双栏', desc: '信息密度高，适合技术岗' },
  { id: 'compact', name: '紧凑社招', desc: '经历多、篇幅紧时使用' },
]
