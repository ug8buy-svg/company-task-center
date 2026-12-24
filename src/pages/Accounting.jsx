import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { PetExpoCard } from './PetExpo'
import AccountingStats from './AccountingStats'

const CATEGORIES = ['主持薪水', '工讀薪水', '住宿', '雜項']
const COMPANIES = ['上聯', '展昭', '威典', '生動', '展源', '揆眾', '其他']
const MAX_PHOTOS = 3

function fmtMoney(n) {
  return '$' + Math.abs(n).toLocaleString()
}

function fmtDate(dateStr) {
  if (!dateStr) return ''
  const [, m, d] = dateStr.split('-')
  return `${parseInt(m)}/${parseInt(d)}`
}

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

// 手機拍照常常是好幾 MB 的原圖，先壓縮再上傳
function compressImage(file, maxDim = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('讀取圖片失敗'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('圖片格式錯誤'))
      img.onload = () => {
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          if (width > height) { height = Math.round(height * maxDim / width); width = maxDim }
          else { width = Math.round(width * maxDim / height); height = maxDim }
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas.getContext('2d').drawImage(img, 0, 0, width, height)
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('圖片壓縮失敗')), 'image/jpeg', quality)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

async function uploadPhoto(blob) {
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
  const { error } = await supabase.storage.from('accounting-photos').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (error) throw error
  const { data } = supabase.storage.from('accounting-photos').getPublicUrl(path)
  return data.publicUrl
}

// ── 帳務卡片 ──
function AccountingCard({ record, daily, expenses, photos, onSettle, onDelete, onEdit }) {
  const [isOpen, setIsOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(null)
  const sortedPhotos = [...photos].sort((a, b) => a.sort_order - b.sort_order)

  const cashCount = daily.reduce((s, d) => s + (d.cash_count || 0), 0)
  const cardCount = daily.reduce((s, d) => s + (d.card_count || 0), 0)
  const totalCount = cashCount + cardCount
  const totalExp = expenses.reduce((s, e) => s + (e.amount || 0), 0)
  const cashLeft = record.cash_left || 0
  const balance = cashLeft - totalExp
  const settled = record.is_settled
  const endDate = record.start_date ? fmtDate(addDays(record.start_date, 3)) : ''

  const labelColor = settled || balance >= 0 ? 'var(--green)' : 'var(--orange)'
  const labelBg = settled || balance >= 0 ? 'rgba(22,163,74,0.10)' : 'rgba(234,88,12,0.10)'
  const labelText = settled
    ? '已結清'
    : balance >= 0
    ? `+${fmtMoney(balance)}`
    : `未結 ${fmtMoney(balance)}`

  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>

      {/* 標題列 */}
      <div
        onClick={() => setIsOpen(v => !v)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', cursor: 'pointer', userSelect: 'none' }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{record.title}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            {fmtDate(record.start_date)} - {endDate}{sortedPhotos.length > 0 ? ' 📍' : ''}
          </div>
        </div>
        <span style={{
          fontSize: 12, fontWeight: 600, color: labelColor, background: labelBg,
          border: `1px solid ${labelColor}`, borderRadius: 20, padding: '2px 10px',
          flexShrink: 0, whiteSpace: 'nowrap',
        }}>{labelText}</span>
        <span style={{
          fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0,
          display: 'inline-block', transition: 'transform 0.2s ease',
          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
        }}>▼</span>
        <button
          onClick={e => { e.stopPropagation(); onEdit(record) }}
          style={{ background: 'none', border: 'none', fontSize: 15, color: 'var(--text-secondary)', padding: '4px', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}
        >✏️</button>
        <button
          onClick={e => { e.stopPropagation(); onDelete(record) }}
          style={{ background: 'none', border: 'none', fontSize: 15, color: 'var(--text-secondary)', padding: '4px', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}
        >🗑️</button>
      </div>

      {/* 展開內容 */}
      <div style={{ display: 'grid', gridTemplateRows: isOpen ? '1fr' : '0fr', transition: 'grid-template-rows 0.2s ease' }}>
        <div style={{ overflow: 'hidden' }}>
          <div style={{ borderTop: '1px solid var(--border)', padding: '14px 16px 16px' }}>

            {/* 位置圖 */}
            {sortedPhotos.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: 0.5 }}>位置圖</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {sortedPhotos.map((p, i) => (
                    <img
                      key={p.id}
                      src={p.url}
                      alt="攤位位置圖"
                      onClick={e => { e.stopPropagation(); setLightboxIndex(i) }}
                      style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)', cursor: 'pointer' }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* 業績 */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: 0.5 }}>業績</div>
              {daily.sort((a, b) => a.day_index - b.day_index).map(d => (
                <div key={d.day_index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{fmtDate(d.date)}</span>
                  <span style={{ color: 'var(--text-primary)' }}>現金 {d.cash_count || 0} 張　刷卡 {d.card_count || 0} 張</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-secondary)', paddingTop: 8 }}>
                <span>現金小計</span><span>{cashCount} 張</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-secondary)' }}>
                <span>刷卡小計</span><span>{cardCount} 張</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', paddingTop: 4 }}>
                <span>業績合計</span><span>{totalCount} 張</span>
              </div>
            </div>

            {/* 支出 */}
            {expenses.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: 0.5 }}>支出</div>
                {expenses.map((e, i) => (
                  <div key={e.id || i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ color: 'var(--text-primary)' }}>
                      {e.category === '雜項' && e.note ? e.note : e.category}
                    </span>
                    <span style={{ color: 'var(--text-primary)' }}>{fmtMoney(e.amount)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', paddingTop: 8 }}>
                  <span>總支出</span><span>{fmtMoney(totalExp)}</span>
                </div>
              </div>
            )}

            {/* 結算 */}
            <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10, letterSpacing: 0.5 }}>結算</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-primary)', marginBottom: 4 }}>
                <span>現金餘額</span><span>{fmtMoney(cashLeft)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 12 }}>
                <span style={{ color: 'var(--text-primary)' }}>結算金額</span>
                <span style={{ fontWeight: 700, color: balance >= 0 ? 'var(--green)' : 'var(--orange)' }}>
                  {balance >= 0 ? `+${fmtMoney(balance)}` : `-${fmtMoney(balance)}`}
                </span>
              </div>

              {!settled && balance < 0 && (
                <div style={{
                  background: 'rgba(234,88,12,0.10)', border: '1px solid var(--orange)',
                  borderRadius: 8, padding: '10px', marginBottom: 10,
                  textAlign: 'center', fontSize: 15, fontWeight: 700, color: 'var(--orange)',
                }}>
                  劉姐需匯款 {fmtMoney(balance)}
                </div>
              )}

              {settled ? (
                <div style={{ textAlign: 'center', color: 'var(--green)', fontWeight: 600, fontSize: 14, padding: '4px 0' }}>
                  ✓ 已結清
                  {record.settled_at && (
                    <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--text-secondary)', marginLeft: 8 }}>
                      {record.settled_at.slice(0, 10).replace(/-/g, '/')} 結清
                    </span>
                  )}
                </div>
              ) : (
                <button
                  onClick={e => { e.stopPropagation(); onSettle(record.id) }}
                  style={{
                    width: '100%', background: 'var(--green)', color: '#fff',
                    border: 'none', borderRadius: 8, padding: '9px', fontSize: 14,
                    fontWeight: 600, cursor: 'pointer',
                  }}
                >標記已結清</button>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* 位置圖全螢幕檢視 */}
      {lightboxIndex !== null && (
        <div
          onClick={() => setLightboxIndex(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000, padding: 20, boxSizing: 'border-box',
          }}
        >
          <img
            src={sortedPhotos[lightboxIndex].url}
            alt="攤位位置圖"
            style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }}
          />
          {sortedPhotos.length > 1 && (
            <>
              <button
                onClick={e => { e.stopPropagation(); setLightboxIndex(i => (i - 1 + sortedPhotos.length) % sortedPhotos.length) }}
                style={{
                  position: 'fixed', left: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff',
                  width: 40, height: 40, borderRadius: '50%', fontSize: 20, cursor: 'pointer', lineHeight: 1,
                }}
              >‹</button>
              <button
                onClick={e => { e.stopPropagation(); setLightboxIndex(i => (i + 1) % sortedPhotos.length) }}
                style={{
                  position: 'fixed', right: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff',
                  width: 40, height: 40, borderRadius: '50%', fontSize: 20, cursor: 'pointer', lineHeight: 1,
                }}
              >›</button>
              <div style={{
                position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)',
                color: '#fff', fontSize: 13, background: 'rgba(0,0,0,0.4)', borderRadius: 12, padding: '3px 10px',
              }}>{lightboxIndex + 1} / {sortedPhotos.length}</div>
            </>
          )}
          <button
            onClick={() => setLightboxIndex(null)}
            style={{
              position: 'fixed', top: 16, right: 16,
              background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff',
              width: 36, height: 36, borderRadius: '50%', fontSize: 18, cursor: 'pointer', lineHeight: 1,
            }}
          >✕</button>
        </div>
      )}
    </div>
  )
}

// ── 新增 / 編輯表單 ──
function AccountingForm({ onSave, onCancel, initialRecord, initialDaily, initialExpenses, initialPhotos }) {
  const isEdit = !!initialRecord
  const today = new Date()
  const [kind, setKind] = useState(initialRecord?.kind ?? 'travel')
  const isPet = kind === 'pet'

  const [title, setTitle] = useState(initialRecord?.title ?? '')
  const [company, setCompany] = useState(initialRecord?.company ?? '')
  const [startDate, setStartDate] = useState(initialRecord?.start_date ?? '')
  const [cashLeft, setCashLeft] = useState(
    initialRecord?.cash_left != null ? String(initialRecord.cash_left) : ''
  )
  const [days, setDays] = useState(() => {
    if (isEdit && initialDaily?.length) {
      return Array.from({ length: 4 }, (_, i) => {
        const d = initialDaily.find(x => x.day_index === i + 1)
        return {
          day_index: i + 1,
          date: d?.date ?? '',
          cash_count: d ? String(d.cash_count) : '',
          card_count: d ? String(d.card_count) : '',
        }
      })
    }
    return [
      { day_index: 1, date: '', cash_count: '', card_count: '' },
      { day_index: 2, date: '', cash_count: '', card_count: '' },
      { day_index: 3, date: '', cash_count: '', card_count: '' },
      { day_index: 4, date: '', cash_count: '', card_count: '' },
    ]
  })
  const [expenses, setExpenses] = useState(() =>
    isEdit
      ? (initialExpenses ?? []).map(e => ({ ...e, tempId: e.id }))
      : []
  )
  const [saving, setSaving] = useState(false)
  const [photos, setPhotos] = useState(() =>
    isEdit
      ? [...(initialPhotos ?? [])].sort((a, b) => a.sort_order - b.sort_order).map(p => ({ tempId: p.id, existingUrl: p.url, file: null }))
      : []
  )

  function handleAddPhotos(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setPhotos(prev => {
      const room = MAX_PHOTOS - prev.length
      return [...prev, ...files.slice(0, room).map(file => ({ tempId: Date.now() + Math.random(), existingUrl: null, file }))]
    })
  }

  function removePhoto(tempId) {
    setPhotos(prev => prev.filter(p => p.tempId !== tempId))
  }

  const year = startDate ? parseInt(startDate.split('-')[0]) : today.getFullYear()

  function handleStartDateChange(val) {
    setStartDate(val)
    if (!val) {
      setDays(prev => prev.map(d => ({ ...d, date: '' })))
      return
    }
    setDays(prev => prev.map((d, i) => ({ ...d, date: addDays(val, i) })))
  }

  function addExpense() {
    setExpenses(prev => [...prev, { tempId: Date.now() + Math.random(), category: '主持薪水', note: '', amount: '' }])
  }

  function updateExpense(tempId, updated) {
    setExpenses(prev => prev.map(e => e.tempId === tempId ? { ...updated, tempId } : e))
  }

  function removeExpense(tempId) {
    setExpenses(prev => prev.filter(e => e.tempId !== tempId))
  }

  const cashCount = days.reduce((s, d) => s + (parseInt(d.cash_count) || 0), 0)
  const cardCount = days.reduce((s, d) => s + (parseInt(d.card_count) || 0), 0)
  const totalCount = cashCount + cardCount
  const totalExp = expenses.reduce((s, e) => s + (parseInt(e.amount) || 0), 0)
  const cashLeftNum = parseInt(cashLeft) || 0
  const balance = cashLeftNum - totalExp

  async function handleSave() {
    if (!title.trim()) { alert('請填入抬頭'); return }
    if (!startDate) { alert('請選擇開始日期'); return }
    if (!company) { alert('請選擇展覽公司'); return }
    setSaving(true)
    try {
      // 上傳所有新選的位置圖（已存在的沿用原本網址，不重複上傳）
      const finalPhotos = await Promise.all(
        photos.map(async (p, i) => ({
          url: p.existingUrl || await uploadPhoto(await compressImage(p.file)),
          sort_order: i,
        }))
      )

      if (isEdit) {
        // ── 編輯模式：UPDATE ──
        const { data: rec, error: recErr } = await supabase
          .from('accounting_records')
          .update({ year, title: title.trim(), company, start_date: startDate, cash_left: cashLeftNum })
          .eq('id', initialRecord.id)
          .select().single()
        if (recErr) throw recErr

        // 逐天更新（各天已存在，只更新數量和日期；寵物展沒有逐天張數）
        const dailyResults = isPet ? [] : await Promise.all(
          days.map((d, i) =>
            supabase.from('accounting_daily')
              .update({
                date: d.date || addDays(startDate, i),
                cash_count: parseInt(d.cash_count) || 0,
                card_count: parseInt(d.card_count) || 0,
              })
              .eq('record_id', initialRecord.id)
              .eq('day_index', d.day_index)
              .select()
          )
        )
        const dailyData = dailyResults.flatMap(r => r.data || [])

        // 支出：刪除舊的，重新寫入
        await supabase.from('accounting_expenses').delete().eq('record_id', initialRecord.id)
        const expRows = expenses
          .filter(e => parseInt(e.amount) > 0)
          .map((e, i) => ({
            record_id: initialRecord.id,
            category: e.category,
            note: e.note || null,
            amount: parseInt(e.amount),
            sort_order: i,
          }))
        let expData = []
        if (expRows.length > 0) {
          const { data, error: expErr } = await supabase.from('accounting_expenses').insert(expRows).select()
          if (expErr) throw expErr
          expData = data || []
        }

        // 位置圖：刪除舊的，重新寫入
        await supabase.from('accounting_photos').delete().eq('record_id', initialRecord.id)
        let photoData = []
        if (finalPhotos.length > 0) {
          const { data, error: photoErr } = await supabase.from('accounting_photos')
            .insert(finalPhotos.map(p => ({ record_id: initialRecord.id, url: p.url, sort_order: p.sort_order })))
            .select()
          if (photoErr) throw photoErr
          photoData = data || []
        }
        onSave(rec, dailyData, expData, photoData)
      } else {
        // ── 新增模式：INSERT ──
        const { data: rec, error: recErr } = await supabase
          .from('accounting_records')
          .insert({ year, title: title.trim(), company, start_date: startDate, cash_left: cashLeftNum, kind })
          .select().single()
        if (recErr) throw recErr

        let dailyData = []
        if (!isPet) {
          const dailyRows = days.map((d, i) => ({
            record_id: rec.id,
            day_index: d.day_index,
            date: d.date || addDays(startDate, i),
            cash_count: parseInt(d.cash_count) || 0,
            card_count: parseInt(d.card_count) || 0,
          }))
          const { data, error: dailyErr } = await supabase.from('accounting_daily').insert(dailyRows).select()
          if (dailyErr) throw dailyErr
          dailyData = data
        }

        const expRows = expenses
          .filter(e => parseInt(e.amount) > 0)
          .map((e, i) => ({
            record_id: rec.id,
            category: e.category,
            note: e.note || null,
            amount: parseInt(e.amount),
            sort_order: i,
          }))
        let expData = []
        if (expRows.length > 0) {
          const { data, error: expErr } = await supabase.from('accounting_expenses').insert(expRows).select()
          if (expErr) throw expErr
          expData = data || []
        }

        let photoData = []
        if (finalPhotos.length > 0) {
          const { data, error: photoErr } = await supabase.from('accounting_photos')
            .insert(finalPhotos.map(p => ({ record_id: rec.id, url: p.url, sort_order: p.sort_order })))
            .select()
          if (photoErr) throw photoErr
          photoData = data || []
        }
        onSave(rec, dailyData || [], expData, photoData)
      }
    } catch {
      alert('儲存失敗，請重試')
      setSaving(false)
    }
  }

  const inp = {
    padding: '8px 10px', fontSize: 14, border: '1px solid var(--border)', borderRadius: 8,
    background: 'var(--bg)', color: 'var(--text-primary)', outline: 'none', fontFamily: 'inherit',
    width: '100%', boxSizing: 'border-box',
  }
  const lbl = { fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5, display: 'block' }

  return (
    <div className="slide-in-top" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: 16, marginBottom: 20 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>
        {isEdit ? '編輯帳務' : '新增帳務'}
      </div>

      {/* 帳務類型 */}
      {!isEdit && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {[['travel', '旅展'], ['pet', '寵物展']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => setKind(k)} style={{
              flex: 1, padding: '8px', fontSize: 14, fontWeight: 600, borderRadius: 8, cursor: 'pointer',
              border: `1px solid ${kind === k ? 'var(--blue)' : 'var(--border)'}`,
              background: kind === k ? 'var(--blue)' : 'var(--bg)', color: kind === k ? '#fff' : 'var(--text-secondary)',
            }}>{label}</button>
          ))}
        </div>
      )}

      {/* 基本資訊 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
        <div>
          <span style={lbl}>年份</span>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '6px 0' }}>{year} 年</div>
        </div>
        <div>
          <label style={lbl}>抬頭</label>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder={isPet ? '例：南港寵物展' : '例：世貿一館（上聯）'} maxLength={100} style={inp}
            onFocus={e => e.target.style.borderColor = 'var(--blue)'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
        </div>
        <div>
          <label style={lbl}>展覽公司</label>
          <select value={company} onChange={e => setCompany(e.target.value)} style={inp}>
            <option value="">請選擇</option>
            {COMPANIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={lbl}>展覽開始日期</label>
          <input type="date" value={startDate} onChange={e => handleStartDateChange(e.target.value)}
            style={{ ...inp, WebkitAppearance: 'none', appearance: 'none', textAlign: 'left' }}
            onFocus={e => e.target.style.borderColor = 'var(--blue)'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
        </div>
        <div>
          <label style={lbl}>現金餘額（老闆留下的現金）</label>
          <input type="number" value={cashLeft} onChange={e => setCashLeft(e.target.value)} placeholder="0" style={inp}
            onFocus={e => e.target.style.borderColor = 'var(--blue)'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
        </div>
        <div>
          <label style={lbl}>位置圖（選填，最多 {MAX_PHOTOS} 張）</label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {photos.map(p => (
              <div key={p.tempId} style={{ position: 'relative' }}>
                <img src={p.existingUrl || URL.createObjectURL(p.file)} alt="位置圖預覽"
                  style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
                <button type="button" onClick={() => removePhoto(p.tempId)}
                  style={{
                    position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%',
                    background: 'var(--red)', color: '#fff', border: 'none', fontSize: 12, cursor: 'pointer', lineHeight: 1,
                  }}>✕</button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label style={{
                width: 64, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px dashed var(--border)', borderRadius: 8, fontSize: 22,
                color: 'var(--text-secondary)', cursor: 'pointer', flexShrink: 0,
              }}>
                ＋
                <input type="file" accept="image/*" multiple onChange={handleAddPhotos} style={{ display: 'none' }} />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* 四天業績（寵物展改在卡片裡逐筆記銷售） */}
      {!isPet && <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 10 }}>四天業績</div>
        {days.map((d, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 1fr', gap: 8, marginBottom: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
              {d.date ? fmtDate(d.date) : `第${i + 1}天`}
            </span>
            <input
              type="number" value={d.cash_count} placeholder="現金張數"
              onChange={e => setDays(prev => prev.map((dd, j) => j === i ? { ...dd, cash_count: e.target.value } : dd))}
              style={inp}
              onFocus={e => e.target.style.borderColor = 'var(--blue)'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
            <input
              type="number" value={d.card_count} placeholder="刷卡張數"
              onChange={e => setDays(prev => prev.map((dd, j) => j === i ? { ...dd, card_count: e.target.value } : dd))}
              style={inp}
              onFocus={e => e.target.style.borderColor = 'var(--blue)'} onBlur={e => e.target.style.borderColor = 'var(--border)'} />
          </div>
        ))}
      </div>}

      {/* 支出明細 */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 10 }}>支出明細</div>
        {expenses.map(e => (
          <div key={e.tempId} style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                value={e.category}
                onChange={ev => updateExpense(e.tempId, { ...e, category: ev.target.value, note: ev.target.value !== '雜項' ? '' : e.note })}
                style={{ flex: 1, padding: '8px 6px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text-primary)', outline: 'none' }}
              >
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="number" value={e.amount} placeholder="金額"
                onChange={ev => updateExpense(e.tempId, { ...e, amount: ev.target.value })}
                style={{ ...inp, width: 110, flexShrink: 0 }}
                onFocus={ev => ev.target.style.borderColor = 'var(--blue)'} onBlur={ev => ev.target.style.borderColor = 'var(--border)'} />
              <button onClick={() => removeExpense(e.tempId)}
                style={{ background: 'none', border: 'none', fontSize: 16, color: 'var(--text-secondary)', cursor: 'pointer', flexShrink: 0, padding: '0 4px', lineHeight: 1 }}>🗑️</button>
            </div>
            {e.category === '雜項' && (
              <input value={e.note} onChange={ev => updateExpense(e.tempId, { ...e, note: ev.target.value })}
                placeholder="請填說明（例：文具、膠帶）"
                style={{ ...inp, marginTop: 6 }}
                onFocus={ev => ev.target.style.borderColor = 'var(--blue)'} onBlur={ev => ev.target.style.borderColor = 'var(--border)'} />
            )}
          </div>
        ))}
        <button onClick={addExpense}
          style={{ background: 'none', border: '1px dashed var(--border)', borderRadius: 8, padding: '8px 14px', fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', width: '100%', marginTop: 4 }}>
          ＋ 新增支出項目
        </button>
      </div>

      {/* 即時總覽 */}
      {isPet ? (
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
          總支出 {fmtMoney(totalExp)}。儲存後在卡片裡點「＋ 記一筆銷售」記帳、點「商品與帶貨」設定庫存。
        </div>
      ) : <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '12px 14px', marginBottom: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: 0.5 }}>總覽</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-secondary)', marginBottom: 4 }}>
          <span>現金小計</span><span>{cashCount} 張</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-secondary)', marginBottom: 4 }}>
          <span>刷卡小計</span><span>{cardCount} 張</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-primary)', marginBottom: 4 }}>
          <span>業績合計</span><span>{totalCount} 張</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-primary)', marginBottom: 4 }}>
          <span>總支出</span><span>{fmtMoney(totalExp)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}>
          <span style={{ color: 'var(--text-primary)' }}>結算金額</span>
          <span style={{ color: balance >= 0 ? 'var(--green)' : 'var(--orange)' }}>
            {balance >= 0 ? `+${fmtMoney(balance)}` : `-${fmtMoney(balance)}`}
          </span>
        </div>
      </div>}

      {/* 按鈕 */}
      <div style={{ display: 'flex', gap: 10 }}>
        <button onClick={handleSave} disabled={saving}
          style={{ flex: 1, background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px', fontSize: 15, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? '儲存中...' : isEdit ? '更新帳務' : '儲存帳務'}
        </button>
        <button onClick={onCancel}
          style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-secondary)', borderRadius: 8, padding: '10px 16px', fontSize: 15, cursor: 'pointer' }}>
          取消
        </button>
      </div>
    </div>
  )
}

// 帳務明細分組用：旅展/寵物展 + 展覽公司
function groupKey(r) {
  return `${r.kind === 'pet' ? 'pet' : 'travel'}-${r.company || '未填公司'}`
}

// ── 主頁面 ──
export default function Accounting() {
  const navigate = useNavigate()
  const [records, setRecords] = useState([])
  const [daily, setDaily] = useState([])
  const [expenses, setExpenses] = useState([])
  const [photos, setPhotos] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [listYear, setListYear] = useState(null)
  const [openGroups, setOpenGroups] = useState(new Set())
  const [view, setView] = useState('list')

  useEffect(() => { init() }, [])

  async function init() {
    setLoading(true)
    const [{ data: rData }, { data: dData }, { data: eData }, { data: pData }] = await Promise.all([
      supabase.from('accounting_records').select('*').order('start_date', { ascending: false }),
      supabase.from('accounting_daily').select('*').order('day_index'),
      supabase.from('accounting_expenses').select('*').order('sort_order'),
      supabase.from('accounting_photos').select('*').order('sort_order'),
    ])
    const recs = rData ?? []
    setRecords(recs)
    setDaily(dData ?? [])
    setExpenses(eData ?? [])
    setPhotos(pData ?? [])
    const currentYear = new Date().getFullYear()
    const years = [...new Set(recs.map(r => r.year))].sort((a, b) => b - a)
    const yr = years.includes(currentYear) ? currentYear : years[0]
    setListYear(yr ?? null)
    // 有未結清帳務的公司預設展開
    setOpenGroups(new Set(recs.filter(r => r.year === yr && !r.is_settled).map(groupKey)))
    setLoading(false)
  }

  const years = [...new Set(records.map(r => r.year))].sort((a, b) => a - b)
  const activeYear = years.includes(listYear) ? listYear : years[years.length - 1]

  function toggleGroup(key) {
    setOpenGroups(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })
  }

  function changeYear(yr) {
    setListYear(yr)
    setOpenGroups(new Set(records.filter(r => r.year === yr && !r.is_settled).map(groupKey)))
  }

  async function handleSettle(recordId) {
    const settled_at = new Date().toISOString()
    const { error } = await supabase.from('accounting_records').update({ is_settled: true, settled_at }).eq('id', recordId)
    if (error) { alert('操作失敗，請重試'); return }
    setRecords(prev => prev.map(r => r.id === recordId ? { ...r, is_settled: true, settled_at } : r))
  }

  async function handleDelete(record) {
    if (!window.confirm(`確定要刪除「${record.title}」嗎？所有明細也會一起刪除。`)) return
    const { error } = await supabase.from('accounting_records').delete().eq('id', record.id)
    if (error) { alert('操作失敗，請重試'); return }
    setRecords(prev => prev.filter(r => r.id !== record.id))
    setDaily(prev => prev.filter(d => d.record_id !== record.id))
    setExpenses(prev => prev.filter(e => e.record_id !== record.id))
    setPhotos(prev => prev.filter(p => p.record_id !== record.id))
  }

  function handleSave(rec, newDaily, newExpenses, newPhotos) {
    setRecords(prev => {
      const updated = [rec, ...prev]
      return updated.sort((a, b) => b.start_date.localeCompare(a.start_date))
    })
    setDaily(prev => [...prev, ...newDaily])
    setExpenses(prev => [...prev, ...newExpenses])
    setPhotos(prev => [...prev, ...(newPhotos || [])])
    setListYear(rec.year)
    setOpenGroups(prev => new Set([...prev, groupKey(rec)]))
    setShowForm(false)
  }

  function handleEditSave(rec, newDaily, newExpenses, newPhotos) {
    setRecords(prev =>
      prev.map(r => r.id === rec.id ? rec : r)
        .sort((a, b) => b.start_date.localeCompare(a.start_date))
    )
    setDaily(prev => [...prev.filter(d => d.record_id !== rec.id), ...newDaily])
    setExpenses(prev => [...prev.filter(e => e.record_id !== rec.id), ...newExpenses])
    setPhotos(prev => [...prev.filter(p => p.record_id !== rec.id), ...(newPhotos || [])])
    setListYear(rec.year)
    setOpenGroups(prev => new Set([...prev, groupKey(rec)]))
    setEditingId(null)
  }

  function renderRecord(record) {
    return editingId === record.id ? (
      <AccountingForm
        key={record.id}
        initialRecord={record}
        initialDaily={daily.filter(d => d.record_id === record.id)}
        initialExpenses={expenses.filter(e => e.record_id === record.id)}
        initialPhotos={photos.filter(p => p.record_id === record.id)}
        onSave={handleEditSave}
        onCancel={() => setEditingId(null)}
      />
    ) : record.kind === 'pet' ? (
      <PetExpoCard
        key={record.id}
        record={record}
        expenses={expenses.filter(e => e.record_id === record.id)}
        photos={photos.filter(p => p.record_id === record.id)}
        onSettle={handleSettle}
        onDelete={handleDelete}
        onEdit={() => setEditingId(record.id)}
      />
    ) : (
      <AccountingCard
        key={record.id}
        record={record}
        daily={daily.filter(d => d.record_id === record.id)}
        expenses={expenses.filter(e => e.record_id === record.id)}
        photos={photos.filter(p => p.record_id === record.id)}
        onSettle={handleSettle}
        onDelete={handleDelete}
        onEdit={() => setEditingId(record.id)}
      />
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>

      <header style={{
        background: 'var(--card)', borderBottom: '1px solid var(--border)',
        height: 56, padding: '0 20px',
        display: 'flex', alignItems: 'center', gap: 12,
        position: 'sticky', top: 0, zIndex: 10,
      }}>
        <button onClick={() => navigate('/')}
          style={{ background: 'none', border: 'none', fontSize: 20, color: 'var(--text-secondary)', padding: '4px 8px', borderRadius: 8, lineHeight: 1, cursor: 'pointer' }}>←</button>
        <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', flex: 1 }}>劉姐旅展帳務</span>
        <button onClick={() => { setShowForm(v => !v); setEditingId(null); setView('list') }}
          style={{ background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 10, padding: '7px 14px', fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          ＋ 新增帳務
        </button>
      </header>

      <main style={{ padding: '20px 16px', maxWidth: 680, margin: '0 auto' }}>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {[['list', '帳務明細'], ['stats', '年度統計']].map(([k, label]) => (
            <button key={k} onClick={() => setView(k)} style={{
              flex: 1, height: 44, borderRadius: 10, fontSize: 15, fontWeight: 600, cursor: 'pointer',
              border: `1px solid ${view === k ? 'var(--blue)' : 'var(--border)'}`,
              background: view === k ? 'var(--blue)' : 'var(--card)',
              color: view === k ? '#fff' : 'var(--text-secondary)',
            }}>{label}</button>
          ))}
        </div>

        {!loading && view === 'stats' && (
          <AccountingStats records={records} daily={daily} expenses={expenses} />
        )}

        {showForm && (
          <AccountingForm
            onSave={handleSave}
            onCancel={() => setShowForm(false)}
          />
        )}

        {loading && <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 48 }}>載入中...</p>}

        {!loading && records.length === 0 && !showForm && (
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 48 }}>尚未有帳務記錄</p>
        )}

        {!loading && view === 'list' && years.length > 0 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            {years.map(y => (
              <button key={y} onClick={() => changeYear(y)} style={{
                flex: 1, height: 44, borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: 'pointer',
                border: `1px solid ${y === activeYear ? 'var(--text-primary)' : 'var(--border)'}`,
                background: y === activeYear ? 'var(--text-primary)' : 'var(--card)',
                color: y === activeYear ? 'var(--card)' : 'var(--text-secondary)',
              }}>{y}</button>
            ))}
          </div>
        )}

        {!loading && view === 'list' && [['travel', '旅遊展'], ['pet', '寵物展']].map(([kind, kindLabel]) => {
          const kindRecords = records.filter(r => r.year === activeYear && (kind === 'pet' ? r.kind === 'pet' : r.kind !== 'pet'))
          if (!kindRecords.length) return null
          const companies = {}
          kindRecords.forEach(r => {
            const c = r.company || '未填公司'
            if (!companies[c]) companies[c] = []
            companies[c].push(r)
          })
          const companyList = Object.entries(companies).sort((a, b) => b[1].length - a[1].length)
          return (
            <div key={kind} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: '14px 14px 6px', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>{kindLabel}</span>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{kindRecords.length} 場</span>
              </div>
              {companyList.map(([company, list], ci) => {
                const key = `${kind}-${company}`
                const isOpen = openGroups.has(key)
                const unsettled = list.filter(r => !r.is_settled).length
                return (
                  <div key={key} style={{ borderTop: ci === 0 ? 'none' : '1px solid var(--border)' }}>
                    <div onClick={() => toggleGroup(key)}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer', userSelect: 'none' }}>
                      <span style={{ width: 14, fontSize: 12, color: 'var(--text-secondary)' }}>{isOpen ? '▾' : '▸'}</span>
                      <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{company}</span>
                      {unsettled > 0 && (
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--orange)', border: '1px solid var(--orange)', borderRadius: 20, padding: '1px 8px', whiteSpace: 'nowrap' }}>{unsettled} 筆未結清</span>
                      )}
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{list.length} 場</span>
                    </div>
                    {isOpen && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 12 }}>
                        {list.map(renderRecord)}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}

      </main>
    </div>
  )
}
