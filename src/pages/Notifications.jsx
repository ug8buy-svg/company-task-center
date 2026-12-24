import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const CATEGORIES = ['旅遊展', '寵物展']
const COMPANIES  = ['上聯', '展昭', '威典', '生動', '展源', '揆眾', '其他']

const inputStyle = {
  width: '100%', padding: '9px 12px', fontSize: 14,
  border: '1px solid var(--border)', borderRadius: 8,
  background: 'var(--bg)', color: 'var(--text-primary)',
  outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
}

function sortExhibitions(list) {
  const today = new Date().toISOString().slice(0, 10)
  const upcoming = list
    .filter(ex => (ex.end_date || ex.event_date) >= today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
  const past = list
    .filter(ex => (ex.end_date || ex.event_date) < today)
    .sort((a, b) => b.event_date.localeCompare(a.event_date))
  return [...upcoming, ...past]
}

function fmtShort(dateStr) {
  if (!dateStr) return ''
  const [, m, d] = dateStr.split('-')
  return `${parseInt(m)}/${parseInt(d)}`
}

function detectCollisions(exhibitions) {
  const pairs = []
  for (let i = 0; i < exhibitions.length; i++) {
    for (let j = i + 1; j < exhibitions.length; j++) {
      const a = exhibitions[i]
      const b = exhibitions[j]
      const startA = a.event_date
      const endA   = a.end_date || a.event_date
      const startB = b.event_date
      const endB   = b.end_date || b.event_date
      if (startA <= endB && endA >= startB) {
        const overlapStart = startA >= startB ? startA : startB
        const overlapEnd   = endA <= endB ? endA : endB
        pairs.push({ a, b, overlapStart, overlapEnd })
      }
    }
  }
  return pairs
}

// ── 依公司分組的類型卡片（統計方塊＋公司清單） ──
function CategoryCompanySection({ category, year, exList, collidedIds, onDelete }) {
  const [openSet, setOpenSet] = useState(new Set())
  const today = new Date().toISOString().slice(0, 10)

  const byCompany = {}
  exList.forEach(ex => {
    const co = ex.company || '未填公司'
    if (!byCompany[co]) byCompany[co] = []
    byCompany[co].push(ex)
  })
  const companies = Object.keys(byCompany).sort((a, b) =>
    byCompany[b].length - byCompany[a].length || a.localeCompare(b, 'zh-Hant'))
  companies.forEach(co => byCompany[co].sort((a, b) => a.event_date.localeCompare(b.event_date)))

  function toggle(co, forceOpen) {
    setOpenSet(prev => {
      const next = new Set(prev)
      if (forceOpen || !next.has(co)) next.add(co); else next.delete(co)
      return next
    })
  }

  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: 16, marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
        <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>{category}</span>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{year} 年共 {exList.length} 場</span>
      </div>

      {/* 各公司場數 */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(companies.length, 4)}, minmax(0, 1fr))`, gap: 8, marginBottom: 14 }}>
        {companies.map(co => {
          const on = openSet.has(co)
          return (
            <button key={co} onClick={() => toggle(co)} style={{
              border: on ? '1.5px solid var(--blue)' : '1px solid var(--border)',
              background: on ? 'rgba(37,99,235,0.08)' : 'var(--bg)',
              borderRadius: 10, padding: '10px 4px', textAlign: 'center', cursor: 'pointer', fontFamily: 'inherit',
            }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: on ? 'var(--blue)' : 'var(--text-secondary)' }}>{co}</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: on ? 'var(--blue)' : 'var(--text-primary)' }}>
                {byCompany[co].length}<span style={{ fontSize: 12, fontWeight: 500 }}> 場</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* 公司清單 */}
      {companies.map(co => {
        const open = openSet.has(co)
        return (
          <div key={co} style={{ borderTop: '1px solid var(--border)' }}>
            <button onClick={() => toggle(co)} style={{
              width: '100%', minHeight: 44, background: 'none', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', textAlign: 'left', padding: 0, fontFamily: 'inherit',
            }}>
              <span style={{ width: 20, fontSize: 13, color: 'var(--text-secondary)' }}>{open ? '▾' : '▸'}</span>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{co}</span>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{byCompany[co].length} 場</span>
            </button>
            {open && (
              <div style={{ padding: '0 0 8px 20px' }}>
                {byCompany[co].map(ex => {
                  const past = (ex.end_date || ex.event_date) < today
                  return (
                    <div key={ex.id} style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0',
                      borderBottom: '1px solid var(--border)', fontSize: 14, opacity: past ? 0.5 : 1,
                    }}>
                      <span style={{ width: 92, flexShrink: 0, color: 'var(--text-secondary)' }}>
                        {fmtShort(ex.event_date)}{ex.end_date && ex.end_date !== ex.event_date ? `–${fmtShort(ex.end_date)}` : ''}
                      </span>
                      <span style={{ flex: 1, color: 'var(--text-primary)' }}>{ex.location || ex.name}</span>
                      {collidedIds.has(ex.id) && (
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--red)', flexShrink: 0 }}>撞期</span>
                      )}
                      <button onClick={() => onDelete(ex)} aria-label={`刪除 ${ex.name}`} style={{
                        background: 'none', border: 'none', fontSize: 15, color: 'var(--text-secondary)',
                        cursor: 'pointer', padding: '2px 4px', flexShrink: 0, lineHeight: 1,
                      }}>🗑️</button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── 主頁面 ──
export default function Notifications() {
  const navigate = useNavigate()
  const [exhibitions, setExhibitions] = useState([])
  const [loading,     setLoading]     = useState(true)
  const [showForm,    setShowForm]    = useState(false)
  const [form, setForm] = useState({
    company: '上聯', companyCustom: '', location: '',
    event_date: '', end_date: '', category: '旅遊展',
  })
  const [formError, setFormError] = useState('')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [showCollisions, setShowCollisions] = useState(false)

  useEffect(() => { fetchAll() }, [])

  async function fetchAll() {
    setLoading(true)
    const { data } = await supabase.from('exhibitions').select('*')
    setExhibitions(sortExhibitions(data ?? []))
    setLoading(false)
  }

  async function handleAdd() {
    const companyName = form.company === '其他' ? form.companyCustom.trim() : form.company
    if (!form.location.trim()) { setFormError('請輸入展覽地點'); return }
    if (!companyName)          { setFormError('請輸入展覽公司名稱'); return }
    if (!form.event_date)      { setFormError('請選擇開始日期'); return }
    if (form.end_date && form.end_date < form.event_date) { setFormError('結束日期不可早於開始日期'); return }

    const name = `${form.location.trim()}（${companyName}）`

    const { data, error } = await supabase
      .from('exhibitions')
      .insert({
        name,
        company: companyName,
        location: form.location.trim(),
        event_date: form.event_date,
        end_date: form.end_date || null,
        category: form.category,
      })
      .select()
      .single()

    if (error) { alert('操作失敗，請重試'); return }
    setExhibitions(prev => sortExhibitions([data, ...prev]))
    setForm({ company: '上聯', companyCustom: '', location: '', event_date: '', end_date: '', category: '旅遊展' })
    setShowForm(false)
    setFormError('')
  }

  async function handleDelete(ex) {
    if (!window.confirm(`確定要刪除「${ex.name}」嗎？`)) return
    const { error } = await supabase.from('exhibitions').delete().eq('id', ex.id)
    if (error) { alert('操作失敗，請重試'); return }
    setExhibitions(prev => prev.filter(e => e.id !== ex.id))
  }

  // 年份：有資料的年份都可切換，預設今年（今年沒資料就用最近的一年）
  const years = [...new Set(exhibitions.map(ex => ex.event_date.slice(0, 4)))].sort()
  const activeYear = years.includes(year) ? year : (years[years.length - 1] || year)
  const yearEx = exhibitions.filter(ex => ex.event_date.slice(0, 4) === activeYear)

  const collisions = detectCollisions(exhibitions).filter(({ a, b }) =>
    a.event_date.slice(0, 4) === activeYear || b.event_date.slice(0, 4) === activeYear)
  const collidedIds = new Set(collisions.flatMap(({ a, b }) => [a.id, b.id]))

  const byCategory = {}
  CATEGORIES.forEach(cat => { byCategory[cat] = [] })
  yearEx.forEach(ex => {
    const cat = ex.category || '旅遊展'
    if (!byCategory[cat]) byCategory[cat] = []
    byCategory[cat].push(ex)
  })

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>

      <header style={{
        background: 'var(--card)', borderBottom: '1px solid var(--border)',
        height: 56, padding: '0 20px',
        display: 'flex', alignItems: 'center', gap: 12,
        position: 'sticky', top: 0, zIndex: 10,
      }}>
        <button
          onClick={() => navigate('/')}
          style={{ background: 'none', border: 'none', fontSize: 20, color: 'var(--text-secondary)', padding: '4px 8px', borderRadius: 8, lineHeight: 1, cursor: 'pointer' }}
        >←</button>
        <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', flex: 1 }}>展覽管理</span>
        <button
          onClick={() => { setShowForm(v => !v); setFormError('') }}
          style={{ background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 10, padding: '7px 14px', fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
        >＋ 新增展覽</button>
      </header>

      <main style={{ padding: '20px 16px', maxWidth: 600, margin: '0 auto' }}>

        {loading && (
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 48 }}>載入中...</p>
        )}

        {!loading && (
          <>
            {/* 年份切換 */}
            {years.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                {years.map(y => (
                  <button key={y} onClick={() => setYear(y)} style={{
                    flex: 1, minWidth: 80, height: 44, borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: 15, fontWeight: y === activeYear ? 700 : 600,
                    border: y === activeYear ? '1px solid var(--text-primary)' : '1px solid var(--border)',
                    background: y === activeYear ? 'var(--text-primary)' : 'var(--card)',
                    color: y === activeYear ? 'var(--card)' : 'var(--text-secondary)',
                  }}>{y}</button>
                ))}
              </div>
            )}

            {/* 撞期警示 */}
            {collisions.length > 0 && (
              <div style={{
                background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.4)',
                borderRadius: 12, padding: '12px 14px', marginBottom: 16,
              }}>
                <button onClick={() => setShowCollisions(v => !v)} style={{
                  width: '100%', minHeight: 28, background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', textAlign: 'left', fontFamily: 'inherit',
                  fontSize: 14, fontWeight: 700, color: 'var(--red)', marginBottom: showCollisions ? 8 : 0,
                }}>
                  <span style={{ flex: 1 }}>⚠️ 撞期 {collisions.length} 組</span>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{showCollisions ? '收起 ▴' : '點開看 ▸'}</span>
                </button>
                {showCollisions && collisions.map(({ a, b, overlapStart, overlapEnd }, idx) => {
                  const catA = a.category || '旅遊展'
                  const catB = b.category || '旅遊展'
                  const tagA = catA === '寵物展' ? '寵' : '旅'
                  const tagB = catB === '寵物展' ? '寵' : '旅'
                  const tagStyle = {
                    fontSize: 11, fontWeight: 700,
                    border: '1px solid rgba(220,38,38,0.5)',
                    borderRadius: 4, padding: '1px 5px', marginRight: 4,
                    display: 'inline-block', lineHeight: 1.4,
                  }
                  return (
                    <div key={idx} style={{ fontSize: 13, color: 'var(--red)', lineHeight: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                      <span style={tagStyle}>{tagA}</span>
                      <span style={{ fontWeight: 600 }}>{a.name}</span>
                      <span style={{ opacity: 0.6 }}>×</span>
                      <span style={tagStyle}>{tagB}</span>
                      <span style={{ fontWeight: 600 }}>{b.name}</span>
                      <span style={{ opacity: 0.65, fontSize: 12 }}>
                        {fmtShort(overlapStart)}{overlapStart !== overlapEnd ? `－${fmtShort(overlapEnd)}` : ''}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}

            {/* 新增表單 */}
            {showForm && (
              <div className="slide-in-top" style={{
                background: 'var(--card)', border: '1px solid var(--border)',
                borderRadius: 14, padding: 16, marginBottom: 20,
                display: 'flex', flexDirection: 'column', gap: 12,
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>展覽類型</label>
                  <select
                    value={form.category}
                    onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    style={inputStyle}
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>展覽公司 *</label>
                  <select
                    value={form.company}
                    onChange={e => setForm(f => ({ ...f, company: e.target.value, companyCustom: '' }))}
                    style={inputStyle}
                  >
                    {COMPANIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  {form.company === '其他' && (
                    <input
                      value={form.companyCustom}
                      onChange={e => setForm(f => ({ ...f, companyCustom: e.target.value }))}
                      placeholder="請輸入公司名稱"
                      maxLength={50}
                      style={{ ...inputStyle, marginTop: 6 }}
                      onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                      onBlur={e  => e.target.style.borderColor = 'var(--border)'}
                    />
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>展覽地點 *</label>
                  <input
                    value={form.location}
                    onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                    placeholder="例如：高雄展覽館、台北世貿一館"
                    maxLength={100}
                    style={inputStyle}
                    onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                    onBlur={e  => e.target.style.borderColor = 'var(--border)'}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>開始日期</label>
                  <input
                    type="date" value={form.event_date}
                    onChange={e => setForm(f => ({ ...f, event_date: e.target.value }))}
                    style={inputStyle}
                    onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                    onBlur={e  => e.target.style.borderColor = 'var(--border)'}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>結束日期</label>
                  <input
                    type="date" value={form.end_date}
                    onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                    style={inputStyle}
                    onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                    onBlur={e  => e.target.style.borderColor = 'var(--border)'}
                  />
                </div>
                {formError && (
                  <p style={{ color: 'var(--red)', fontSize: 13, margin: 0 }}>{formError}</p>
                )}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => { setShowForm(false); setFormError('') }}
                    style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-secondary)', borderRadius: 8, padding: '8px 14px', fontSize: 14, cursor: 'pointer' }}
                  >取消</button>
                  <button
                    onClick={handleAdd}
                    style={{ background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
                  >新增</button>
                </div>
              </div>
            )}

            {/* 空狀態 */}
            {exhibitions.length === 0 && !showForm && (
              <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '32px 0' }}>
                尚未新增任何展覽
              </p>
            )}

            {/* 展覽清單 */}
            {exhibitions.length > 0 && CATEGORIES.map(cat =>
              byCategory[cat].length > 0 ? (
                <CategoryCompanySection
                  key={`${cat}-${activeYear}`}
                  category={cat}
                  year={activeYear}
                  exList={byCategory[cat]}
                  collidedIds={collidedIds}
                  onDelete={handleDelete}
                />
              ) : null
            )}
          </>
        )}
      </main>
    </div>
  )
}
