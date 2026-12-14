import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

// 寵物展帳務：商品銷售 + VIP 年卡，業務抽成 15%，庫存每場各自算
const COMMISSION_RATE = 0.15
const CARD_PRICE = 1000
const CARD_NAME = 'VIP 年卡'

function fmtMoney(n) {
  return '$' + Math.abs(n).toLocaleString()
}

function fmtDate(dateStr) {
  if (!dateStr) return ''
  const [, m, d] = dateStr.split('-')
  return `${parseInt(m)}/${parseInt(d)}`
}

function todayStr() {
  const t = new Date()
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

// 單價規則：一般價 → 現場自己帶走（不寄送）先減「自取減」金額 → 會員再打 85 折（四捨五入）
// 有另外填 VIP 價的商品，會員一律用該價格
function unitPrice(price, takeaway, vipFixed, isMember, ship) {
  const base = price - (ship ? 0 : (takeaway || 0))
  if (!isMember) return base
  return vipFixed ?? Math.round(base * 0.85)
}

function productLabel(p) {
  return p.code ? `${p.name}（${p.code}）` : p.name
}

const inp = {
  padding: '8px 10px', fontSize: 14, border: '1px solid var(--border)', borderRadius: 8,
  background: 'var(--bg)', color: 'var(--text-primary)', outline: 'none', fontFamily: 'inherit',
  width: '100%', boxSizing: 'border-box',
}
const sectionTitle = { fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: 0.5 }
const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, padding: '5px 0', borderBottom: '1px solid var(--border)', gap: 8 }
const smallBtn = { background: 'none', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 10px', fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', whiteSpace: 'nowrap' }

// ── 記一筆銷售 ──
function SaleForm({ record, products, stockRows, soldMap, onSaved, onCancel }) {
  const [lines, setLines] = useState([])
  const [isMember, setIsMember] = useState(false)
  const [discount, setDiscount] = useState('')
  const [noCommission, setNoCommission] = useState(false)
  const [note, setNote] = useState('')
  // 記住這場展覽上一筆的日期（存在這台裝置），補登時不用每筆重選
  const lastDateKey = `pet_last_sale_date_${record.id}`
  const [saleDate, setSaleDate] = useState(() => localStorage.getItem(lastDateKey) || todayStr())
  const [ship, setShip] = useState(false)
  const [shipName, setShipName] = useState('')
  const [shipPhone, setShipPhone] = useState('')
  const [shipAddress, setShipAddress] = useState('')
  const [otherName, setOtherName] = useState('')
  const [otherPrice, setOtherPrice] = useState('')
  const [saving, setSaving] = useState(false)

  // 有設定帶貨就只顯示帶去的商品，沒設定就顯示全部商品
  const carriedIds = new Set(stockRows.filter(s => s.carried_qty > 0).map(s => s.product_id))
  const pickable = products.filter(p => p.is_active && (carriedIds.size === 0 || carriedIds.has(p.id)))

  function addProduct(p) {
    setLines(prev => {
      const hit = prev.find(l => l.product_id === p.id)
      if (hit) return prev.map(l => l === hit ? { ...l, qty: l.qty + 1 } : l)
      return [...prev, { key: Math.random(), product_id: p.id, name: productLabel(p), is_card: false, qty: 1, price: p.price, takeaway: p.takeaway_discount || 0, vipFixed: p.vip_price }]
    })
  }

  function addCard() {
    setIsMember(true)
    setLines(prev => {
      const hit = prev.find(l => l.is_card)
      if (hit) return prev.map(l => l === hit ? { ...l, qty: l.qty + 1 } : l)
      return [...prev, { key: Math.random(), product_id: null, name: CARD_NAME, is_card: true, qty: 1, price: CARD_PRICE, takeaway: 0, vipFixed: CARD_PRICE }]
    })
  }

  function addOther() {
    const price = parseInt(otherPrice)
    if (!otherName.trim() || !(price > 0)) { alert('請填品項名稱和價格'); return }
    setLines(prev => [...prev, { key: Math.random(), product_id: null, name: otherName.trim(), is_card: false, qty: 1, price, takeaway: 0, vipFixed: price }])
    setOtherName('')
    setOtherPrice('')
  }

  function changeQty(key, delta) {
    setLines(prev => prev.map(l => l.key === key ? { ...l, qty: l.qty + delta } : l).filter(l => l.qty > 0))
  }

  const unitOf = l => unitPrice(l.price, l.takeaway, l.vipFixed, isMember, ship)
  const sum = lines.reduce((s, l) => s + unitOf(l) * l.qty, 0)
  const discountNum = parseInt(discount) || 0
  const total = sum - discountNum

  async function handleSave() {
    if (lines.length === 0) { alert('請先選商品'); return }
    if (total < 0) { alert('折扣不能大於金額'); return }
    if (ship && (!shipName.trim() || !shipPhone.trim() || !shipAddress.trim())) { alert('寄送請填姓名、電話、地址'); return }
    setSaving(true)
    const { data: sale, error } = await supabase.from('pet_expo_sales').insert({
      record_id: record.id,
      sale_date: saleDate || todayStr(),
      is_member: isMember,
      discount: discountNum,
      total,
      no_commission: noCommission,
      note: note.trim() || null,
      ship,
      ship_name: ship ? shipName.trim() : null,
      ship_phone: ship ? shipPhone.trim() : null,
      ship_address: ship ? shipAddress.trim() : null,
    }).select().single()
    if (error) { alert('儲存失敗，請重試'); setSaving(false); return }
    const { data: itemData, error: itemErr } = await supabase.from('pet_expo_sale_items').insert(
      lines.map(l => ({
        sale_id: sale.id,
        product_id: l.product_id,
        name: l.name,
        is_card: l.is_card,
        qty: l.qty,
        unit_price: unitOf(l),
        subtotal: unitOf(l) * l.qty,
      }))
    ).select()
    if (itemErr) {
      await supabase.from('pet_expo_sales').delete().eq('id', sale.id)
      alert('儲存失敗，請重試')
      setSaving(false)
      return
    }
    localStorage.setItem(lastDateKey, sale.sale_date)
    onSaved({ ...sale, pet_expo_sale_items: itemData || [] })
  }

  const toggle = (on, label, onClick, color = 'var(--blue)') => (
    <button type="button" onClick={onClick} style={{
      flex: 1, padding: '8px 6px', fontSize: 13, fontWeight: 600, borderRadius: 8, cursor: 'pointer',
      border: `1px solid ${on ? color : 'var(--border)'}`, background: on ? color : 'var(--bg)',
      color: on ? '#fff' : 'var(--text-secondary)',
    }}>{on ? '✓ ' : ''}{label}</button>
  )

  return (
    <div className="slide-in-top" style={{ background: 'var(--bg)', border: '1px solid var(--blue)', borderRadius: 12, padding: 12, marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', flex: 1 }}>記一筆銷售</span>
        <input type="date" value={saleDate} onChange={e => setSaleDate(e.target.value)}
          style={{ ...inp, width: 150, padding: '5px 8px', fontSize: 13, WebkitAppearance: 'none', appearance: 'none' }} />
      </div>

      {/* 點商品 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 6, marginBottom: 8 }}>
        <button type="button" onClick={addCard} style={{
          padding: '8px 6px', borderRadius: 8, border: '1px solid var(--orange)', background: 'rgba(234,88,12,0.10)',
          color: 'var(--orange)', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'left',
        }}>
          <div>{CARD_NAME}</div>
          <div style={{ fontSize: 12, fontWeight: 400 }}>{fmtMoney(CARD_PRICE)}</div>
        </button>
        {pickable.map(p => {
          const st = stockRows.find(s => s.product_id === p.id)
          const left = st ? st.carried_qty - (soldMap[p.id] || 0) : null
          return (
            <button type="button" key={p.id} onClick={() => addProduct(p)} style={{
              padding: '8px 6px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)',
              color: 'var(--text-primary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
            }}>
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{productLabel(p)}</div>
              <div style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>
                {fmtMoney(unitPrice(p.price, 0, p.vip_price, isMember, true))}
                {!ship && p.takeaway_discount > 0 && (
                  <span style={{ color: 'var(--green)' }}> 自取 {fmtMoney(unitPrice(p.price, p.takeaway_discount, p.vip_price, isMember, false))}</span>
                )}
                {left !== null ? `・剩 ${left}` : ''}
              </div>
            </button>
          )
        })}
      </div>
      {pickable.length === 0 && (
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>還沒有商品，請先到下方「庫存」新增商品，或用「其他品項」手動輸入。</div>
      )}

      {/* 其他品項 */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        <input value={otherName} onChange={e => setOtherName(e.target.value)} placeholder="其他品項" style={{ ...inp, flex: 1 }} />
        <input type="number" value={otherPrice} onChange={e => setOtherPrice(e.target.value)} placeholder="價格" style={{ ...inp, width: 90 }} />
        <button type="button" onClick={addOther} style={smallBtn}>加入</button>
      </div>

      {/* 已選 */}
      {lines.map(l => (
        <div key={l.key} style={row}>
          <span style={{ flex: 1, color: 'var(--text-primary)' }}>
            {l.name}
            {!ship && l.takeaway > 0 && <span style={{ fontSize: 12, color: 'var(--green)' }}>　自取 −{l.takeaway}</span>}
          </span>
          <button type="button" onClick={() => changeQty(l.key, -1)} style={{ ...smallBtn, padding: '2px 9px' }}>−</button>
          <span style={{ width: 22, textAlign: 'center' }}>{l.qty}</span>
          <button type="button" onClick={() => changeQty(l.key, 1)} style={{ ...smallBtn, padding: '2px 9px' }}>＋</button>
          <span style={{ width: 70, textAlign: 'right' }}>{fmtMoney(unitOf(l) * l.qty)}</span>
        </div>
      ))}

      {/* 選項 */}
      <div style={{ display: 'flex', gap: 6, margin: '12px 0 8px' }}>
        {toggle(isMember, '會員價 85 折', () => setIsMember(v => !v))}
        {toggle(noCommission, '無抽成', () => setNoCommission(v => !v), 'var(--orange)')}
        {toggle(ship, '要寄送', () => setShip(v => !v), 'var(--green)')}
      </div>
      {ship && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={shipName} onChange={e => setShipName(e.target.value)} placeholder="收件人姓名" style={inp} />
            <input type="tel" value={shipPhone} onChange={e => setShipPhone(e.target.value)} placeholder="電話" style={inp} />
          </div>
          <input value={shipAddress} onChange={e => setShipAddress(e.target.value)} placeholder="地址" style={inp} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        <input type="number" value={discount} onChange={e => setDiscount(e.target.value)} placeholder="折扣金額（例：100）" style={{ ...inp, flex: 1 }} />
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="備註" style={{ ...inp, flex: 1 }} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>成交 {fmtMoney(total)}</span>
        <button onClick={onCancel} style={{ ...smallBtn, padding: '9px 14px', fontSize: 14 }}>取消</button>
        <button onClick={handleSave} disabled={saving} style={{
          background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px',
          fontSize: 15, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1,
        }}>{saving ? '儲存中...' : '儲存'}</button>
      </div>
    </div>
  )
}

// ── 商品與帶貨數量 ──
function StockEditor({ record, products, stockRows, onSaved, onCancel }) {
  const [rows, setRows] = useState(() =>
    products.filter(p => p.is_active).map(p => {
      const st = stockRows.find(s => s.product_id === p.id)
      return {
        id: p.id, code: p.code ?? '', name: p.name, price: String(p.price),
        vip_price: p.vip_price != null ? String(p.vip_price) : '',
        takeaway: p.takeaway_discount ? String(p.takeaway_discount) : '',
        qty: st ? String(st.carried_qty) : '', orig: p,
      }
    })
  )
  const [newRows, setNewRows] = useState([])
  const [saving, setSaving] = useState(false)

  const upd = (setter, key, field, val) => setter(prev => prev.map(r => r.key === key || r.id === key ? { ...r, [field]: val } : r))

  async function handleSave() {
    for (const r of newRows) {
      if (r.name.trim() && !(parseInt(r.price) > 0)) { alert(`「${r.name}」請填一般價`); return }
    }
    setSaving(true)
    try {
      // 已有商品：有改才更新
      const changed = rows.filter(r =>
        r.name.trim() && (r.code !== (r.orig.code ?? '') || r.name !== r.orig.name || parseInt(r.price) !== r.orig.price ||
          (parseInt(r.takeaway) || 0) !== (r.orig.takeaway_discount || 0) ||
          (r.vip_price === '' ? null : parseInt(r.vip_price)) !== r.orig.vip_price)
      )
      for (const r of changed) {
        const { error } = await supabase.from('pet_products').update({
          code: r.code.trim() || null, name: r.name.trim(), price: parseInt(r.price) || 0,
          vip_price: r.vip_price === '' ? null : parseInt(r.vip_price),
          takeaway_discount: parseInt(r.takeaway) || 0,
        }).eq('id', r.id)
        if (error) throw error
      }
      // 新商品
      let created = []
      const toCreate = newRows.filter(r => r.name.trim())
      if (toCreate.length > 0) {
        const base = products.length
        const { data, error } = await supabase.from('pet_products').insert(toCreate.map((r, i) => ({
          code: r.code.trim() || null, name: r.name.trim(), price: parseInt(r.price) || 0,
          vip_price: r.vip_price === '' ? null : parseInt(r.vip_price), sort_order: base + i,
          takeaway_discount: parseInt(r.takeaway) || 0,
        }))).select()
        if (error) throw error
        created = toCreate.map((r, i) => ({ ...r, id: data[i].id }))
      }
      // 這場帶去的數量
      const stockUpserts = [...rows, ...created]
        .filter(r => r.qty !== '')
        .map(r => ({ record_id: record.id, product_id: r.id, carried_qty: parseInt(r.qty) || 0 }))
      if (stockUpserts.length > 0) {
        const { error } = await supabase.from('pet_expo_stock').upsert(stockUpserts, { onConflict: 'record_id,product_id' })
        if (error) throw error
      }
      const cleared = rows.filter(r => r.qty === '' && stockRows.some(s => s.product_id === r.id)).map(r => r.id)
      if (cleared.length > 0) {
        await supabase.from('pet_expo_stock').delete().eq('record_id', record.id).in('product_id', cleared)
      }
      onSaved()
    } catch {
      alert('儲存失敗，請重試')
      setSaving(false)
    }
  }

  async function deactivate(r) {
    if (!window.confirm(`「${r.name}」之後不再出現在商品清單？（過去的銷售紀錄會保留）`)) return
    const { error } = await supabase.from('pet_products').update({ is_active: false }).eq('id', r.id)
    if (error) { alert('操作失敗，請重試'); return }
    setRows(prev => prev.filter(x => x.id !== r.id))
  }

  const grid = { display: 'grid', gridTemplateColumns: '1fr 1.6fr 0.9fr 0.8fr 0.9fr 0.8fr 28px', gap: 4, alignItems: 'center', marginBottom: 6 }
  const cell = { ...inp, padding: '6px 6px', fontSize: 13 }

  return (
    <div className="slide-in-top" style={{ background: 'var(--bg)', border: '1px solid var(--blue)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>商品與這場帶去的數量</div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>自取減 = 現場自己帶走（不寄送）每件減多少。會員價空白 = 自動 85 折。帶去數量空白 = 這場沒帶。商品清單每場共用。</div>
      <div style={{ ...grid, fontSize: 12, color: 'var(--text-secondary)' }}>
        <span>編號</span><span>品名</span><span>一般價</span><span>自取減</span><span>會員價</span><span>帶去</span><span />
      </div>
      {rows.map(r => (
        <div key={r.id} style={grid}>
          <input value={r.code} onChange={e => upd(setRows, r.id, 'code', e.target.value)} style={cell} />
          <input value={r.name} onChange={e => upd(setRows, r.id, 'name', e.target.value)} style={cell} />
          <input type="number" value={r.price} onChange={e => upd(setRows, r.id, 'price', e.target.value)} style={cell} />
          <input type="number" value={r.takeaway} onChange={e => upd(setRows, r.id, 'takeaway', e.target.value)} placeholder="0" style={cell} />
          <input type="number" value={r.vip_price} onChange={e => upd(setRows, r.id, 'vip_price', e.target.value)} placeholder={String(Math.round((parseInt(r.price) || 0) * 0.85))} style={cell} />
          <input type="number" value={r.qty} onChange={e => upd(setRows, r.id, 'qty', e.target.value)} style={cell} />
          <button type="button" onClick={() => deactivate(r)} title="停用" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }}>🗑️</button>
        </div>
      ))}
      {newRows.map(r => (
        <div key={r.key} style={grid}>
          <input value={r.code} onChange={e => upd(setNewRows, r.key, 'code', e.target.value)} placeholder="HMPM07" style={cell} />
          <input value={r.name} onChange={e => upd(setNewRows, r.key, 'name', e.target.value)} placeholder="品名" style={cell} />
          <input type="number" value={r.price} onChange={e => upd(setNewRows, r.key, 'price', e.target.value)} placeholder="1299" style={cell} />
          <input type="number" value={r.takeaway} onChange={e => upd(setNewRows, r.key, 'takeaway', e.target.value)} placeholder="0" style={cell} />
          <input type="number" value={r.vip_price} onChange={e => upd(setNewRows, r.key, 'vip_price', e.target.value)} placeholder={r.price ? String(Math.round(parseInt(r.price) * 0.85)) : ''} style={cell} />
          <input type="number" value={r.qty} onChange={e => upd(setNewRows, r.key, 'qty', e.target.value)} style={cell} />
          <button type="button" onClick={() => setNewRows(prev => prev.filter(x => x.key !== r.key))} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }}>✕</button>
        </div>
      ))}
      <button type="button" onClick={() => setNewRows(prev => [...prev, { key: Math.random(), code: '', name: '', price: '', takeaway: '', vip_price: '', qty: '' }])}
        style={{ background: 'none', border: '1px dashed var(--border)', borderRadius: 8, padding: '8px', fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', width: '100%', margin: '4px 0 12px' }}>
        ＋ 新增商品
      </button>
      <div style={{ display: 'flex', gap: 10 }}>
        <button onClick={handleSave} disabled={saving} style={{ flex: 1, background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? '儲存中...' : '儲存'}
        </button>
        <button onClick={onCancel} style={{ ...smallBtn, padding: '9px 16px', fontSize: 14 }}>取消</button>
      </div>
    </div>
  )
}

// ── 寵物展帳務卡片 ──
export function PetExpoCard({ record, expenses, photos, onSettle, onDelete, onEdit }) {
  const [isOpen, setIsOpen] = useState(false)
  const [products, setProducts] = useState([])
  const [stockRows, setStockRows] = useState([])
  const [sales, setSales] = useState([])
  const [showSaleForm, setShowSaleForm] = useState(false)
  const [showStock, setShowStock] = useState(false)
  const [showSales, setShowSales] = useState(false)

  useEffect(() => { load() }, [record.id])

  async function load() {
    const [{ data: p }, { data: st }, { data: s }] = await Promise.all([
      supabase.from('pet_products').select('*').order('sort_order').order('created_at'),
      supabase.from('pet_expo_stock').select('*').eq('record_id', record.id),
      supabase.from('pet_expo_sales').select('*, pet_expo_sale_items(*)').eq('record_id', record.id).order('created_at', { ascending: false }),
    ])
    setProducts(p ?? [])
    setStockRows(st ?? [])
    setSales(s ?? [])
  }

  const allItems = sales.flatMap(s => s.pet_expo_sale_items || [])
  const soldMap = {}
  allItems.forEach(i => { if (i.product_id) soldMap[i.product_id] = (soldMap[i.product_id] || 0) + i.qty })

  const revenue = sales.reduce((s, x) => s + x.total, 0)
  const cardQty = allItems.filter(i => i.is_card).reduce((s, i) => s + i.qty, 0)
  const cardAmt = allItems.filter(i => i.is_card).reduce((s, i) => s + i.subtotal, 0)
  const goodsQty = allItems.filter(i => !i.is_card).reduce((s, i) => s + i.qty, 0)
  const commissionBase = sales.filter(s => !s.no_commission).reduce((s, x) => s + x.total, 0)
  const noCommAmt = revenue - commissionBase
  const commission = Math.round(commissionBase * COMMISSION_RATE)
  const totalExp = expenses.reduce((s, e) => s + (e.amount || 0), 0)
  const cashLeft = record.cash_left || 0
  const balance = cashLeft + revenue - commission - totalExp
  const settled = record.is_settled

  // 每日業績
  const byDay = {}
  sales.forEach(s => {
    if (!byDay[s.sale_date]) byDay[s.sale_date] = { count: 0, total: 0 }
    byDay[s.sale_date].count += 1
    byDay[s.sale_date].total += s.total
  })
  const days = Object.keys(byDay).sort()

  // 熱賣排行（商品，不含年卡）
  const rank = {}
  allItems.filter(i => !i.is_card).forEach(i => { rank[i.name] = (rank[i.name] || 0) + i.qty })
  const top = Object.entries(rank).sort((a, b) => b[1] - a[1]).slice(0, 5)

  // 銷售明細依日期排（早的在前），同一天依記帳先後，方便對帳
  const sortedSales = [...sales].sort((a, b) =>
    a.sale_date.localeCompare(b.sale_date) || a.created_at.localeCompare(b.created_at))

  const pendingShip = sales.filter(s => s.ship && !s.shipped)
  const doneShip = sales.filter(s => s.ship && s.shipped)

  const stockList = stockRows
    .map(st => ({ st, p: products.find(p => p.id === st.product_id) }))
    .filter(x => x.p && x.st.carried_qty > 0)

  const sortedPhotos = [...photos].sort((a, b) => a.sort_order - b.sort_order)
  const lastDay = days.length ? days[days.length - 1] : null

  const labelColor = settled || balance >= 0 ? 'var(--green)' : 'var(--orange)'
  const labelBg = settled || balance >= 0 ? 'rgba(22,163,74,0.10)' : 'rgba(234,88,12,0.10)'
  const labelText = settled ? '已結清' : `營業額 ${fmtMoney(revenue)}`

  async function toggleShipped(sale) {
    const { error } = await supabase.from('pet_expo_sales').update({ shipped: !sale.shipped }).eq('id', sale.id)
    if (error) { alert('操作失敗，請重試'); return }
    setSales(prev => prev.map(s => s.id === sale.id ? { ...s, shipped: !s.shipped } : s))
  }

  async function deleteSale(sale) {
    const desc = (sale.pet_expo_sale_items || []).map(i => `${i.name}×${i.qty}`).join('、')
    if (!window.confirm(`確定刪除這筆銷售？\n${desc}　${fmtMoney(sale.total)}`)) return
    const { error } = await supabase.from('pet_expo_sales').delete().eq('id', sale.id)
    if (error) { alert('操作失敗，請重試'); return }
    setSales(prev => prev.filter(s => s.id !== sale.id))
  }

  const line = (label, value, strong) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: strong ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: strong ? 600 : 400, padding: '2px 0' }}>
      <span>{label}</span><span>{value}</span>
    </div>
  )

  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>

      {/* 標題列 */}
      <div onClick={() => setIsOpen(v => !v)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', cursor: 'pointer', userSelect: 'none' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>🐾 {record.title}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            寵物展・{fmtDate(record.start_date)}{lastDay && lastDay !== record.start_date ? ` - ${fmtDate(lastDay)}` : ''}{sortedPhotos.length > 0 ? ' 📍' : ''}
          </div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: labelColor, background: labelBg, border: `1px solid ${labelColor}`, borderRadius: 20, padding: '2px 10px', flexShrink: 0, whiteSpace: 'nowrap' }}>{labelText}</span>
        <span style={{ fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0, display: 'inline-block', transition: 'transform 0.2s ease', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>▼</span>
        <button onClick={e => { e.stopPropagation(); onEdit(record) }}
          style={{ background: 'none', border: 'none', fontSize: 15, color: 'var(--text-secondary)', padding: '4px', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}>✏️</button>
        <button onClick={e => { e.stopPropagation(); onDelete(record) }}
          style={{ background: 'none', border: 'none', fontSize: 15, color: 'var(--text-secondary)', padding: '4px', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}>🗑️</button>
      </div>

      {isOpen && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '14px 16px 16px' }}>

          {/* 記一筆 */}
          {showSaleForm ? (
            <SaleForm record={record} products={products} stockRows={stockRows} soldMap={soldMap}
              onSaved={sale => { setSales(prev => [sale, ...prev]); setShowSaleForm(false) }}
              onCancel={() => setShowSaleForm(false)} />
          ) : !settled && (
            <button onClick={() => { setShowSaleForm(true); setShowStock(false) }} style={{
              width: '100%', background: 'var(--blue)', color: '#fff', border: 'none', borderRadius: 10,
              padding: '12px', fontSize: 16, fontWeight: 700, cursor: 'pointer', marginBottom: 16,
            }}>＋ 記一筆銷售</button>
          )}

          {/* 位置圖 */}
          {sortedPhotos.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={sectionTitle}>位置圖</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {sortedPhotos.map(p => (
                  <a key={p.id} href={p.url} target="_blank" rel="noreferrer">
                    <img src={p.url} alt="攤位位置圖" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)' }} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* 業績 */}
          <div style={{ marginBottom: 16 }}>
            <div style={sectionTitle}>業績</div>
            {days.length === 0 && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '4px 0' }}>還沒有銷售</div>}
            {days.map(d => (
              <div key={d} style={row}>
                <span style={{ color: 'var(--text-secondary)' }}>{fmtDate(d)}</span>
                <span style={{ color: 'var(--text-primary)' }}>{byDay[d].count} 筆　{fmtMoney(byDay[d].total)}</span>
              </div>
            ))}
            <div style={{ paddingTop: 8 }}>
              {line('商品', `${goodsQty} 件　${fmtMoney(revenue - cardAmt)}`)}
              {line('VIP 年卡', `${cardQty} 張　${fmtMoney(cardAmt)}`)}
              {line('營業額合計', fmtMoney(revenue), true)}
            </div>
            {top.length > 0 && (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>
                熱賣：{top.map(([n, q]) => `${n} ${q} 件`).join('、')}
              </div>
            )}
          </div>

          {/* 銷售明細 */}
          {sales.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div onClick={() => setShowSales(v => !v)} style={{ ...sectionTitle, cursor: 'pointer' }}>
                銷售明細（{sales.length} 筆）{showSales ? '▲' : '▼'}
              </div>
              {showSales && sortedSales.map(s => (
                <div key={s.id} style={{ ...row, alignItems: 'flex-start' }}>
                  <span style={{ color: 'var(--text-secondary)', width: 40, flexShrink: 0 }}>{fmtDate(s.sale_date)}</span>
                  <span style={{ flex: 1, color: 'var(--text-primary)' }}>
                    {(s.pet_expo_sale_items || []).map(i => `${i.name}${i.qty > 1 ? `×${i.qty}` : ''}`).join(' + ')}
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {s.is_member ? '　會員價' : ''}{s.discount ? `　折${s.discount}` : ''}{s.no_commission ? '　無抽成' : ''}{s.ship ? `　寄 ${s.ship_name}` : ''}{s.note ? `　${s.note}` : ''}
                    </span>
                  </span>
                  <span style={{ flexShrink: 0 }}>{fmtMoney(s.total)}</span>
                  {!settled && (
                    <button onClick={() => deleteSale(s)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, padding: 0, flexShrink: 0 }}>🗑️</button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 寄送 */}
          {(pendingShip.length > 0 || doneShip.length > 0) && (
            <div style={{ marginBottom: 16 }}>
              <div style={sectionTitle}>寄送（待寄 {pendingShip.length}・已寄 {doneShip.length}）</div>
              {[...pendingShip, ...doneShip].map(s => (
                <div key={s.id} style={{ ...row, alignItems: 'flex-start', opacity: s.shipped ? 0.5 : 1 }}>
                  <input type="checkbox" checked={s.shipped} onChange={() => toggleShipped(s)} style={{ marginTop: 4 }} />
                  <span style={{ flex: 1, color: 'var(--text-primary)' }}>
                    {s.ship_name}　<a href={`tel:${s.ship_phone}`} style={{ color: 'var(--blue)' }}>{s.ship_phone}</a>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{s.ship_address}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {(s.pet_expo_sale_items || []).filter(i => !i.is_card).map(i => `${i.name}×${i.qty}`).join('、')}
                    </div>
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 庫存 */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ ...sectionTitle, marginBottom: 0, flex: 1 }}>庫存（帶去 / 賣出 / 剩餘）</div>
              {!showStock && <button onClick={() => { setShowStock(true); setShowSaleForm(false) }} style={smallBtn}>商品與帶貨</button>}
            </div>
            {showStock && (
              <StockEditor record={record} products={products} stockRows={stockRows}
                onSaved={async () => { await load(); setShowStock(false) }}
                onCancel={() => setShowStock(false)} />
            )}
            {stockList.length === 0 && !showStock && (
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>尚未設定這場帶去的商品</div>
            )}
            {stockList.map(({ st, p }) => {
              const sold = soldMap[p.id] || 0
              const left = st.carried_qty - sold
              return (
                <div key={st.id} style={row}>
                  <span style={{ flex: 1, color: 'var(--text-primary)' }}>{productLabel(p)}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{st.carried_qty} / {sold} / </span>
                  <span style={{ fontWeight: 600, color: left <= 0 ? 'var(--red)' : 'var(--text-primary)', width: 30, textAlign: 'right' }}>{left}</span>
                </div>
              )
            })}
          </div>

          {/* 支出 */}
          {expenses.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={sectionTitle}>支出</div>
              {expenses.map((e, i) => (
                <div key={e.id || i} style={row}>
                  <span style={{ color: 'var(--text-primary)' }}>{e.category === '雜項' && e.note ? e.note : e.category}</span>
                  <span style={{ color: 'var(--text-primary)' }}>{fmtMoney(e.amount)}</span>
                </div>
              ))}
            </div>
          )}

          {/* 結算 */}
          <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '12px 14px' }}>
            <div style={sectionTitle}>結算</div>
            {line('現金餘額（老闆留下的現金）', fmtMoney(cashLeft))}
            {line('營業額', `+${fmtMoney(revenue)}`)}
            {line(`業務抽成 15%${noCommAmt > 0 ? `（不含無抽成 ${fmtMoney(noCommAmt)}）` : ''}`, `−${fmtMoney(commission)}`)}
            {line('支出', `−${fmtMoney(totalExp)}`)}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 700, margin: '6px 0 12px' }}>
              <span style={{ color: 'var(--text-primary)' }}>應交回公司</span>
              <span style={{ color: balance >= 0 ? 'var(--green)' : 'var(--orange)' }}>{balance >= 0 ? '' : '−'}{fmtMoney(balance)}</span>
            </div>
            {!settled && balance < 0 && (
              <div style={{
                background: 'rgba(234,88,12,0.10)', border: '1px solid var(--orange)', borderRadius: 8, padding: '10px',
                marginBottom: 10, textAlign: 'center', fontSize: 15, fontWeight: 700, color: 'var(--orange)',
              }}>劉姐需匯款 {fmtMoney(balance)}</div>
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
              <button onClick={() => onSettle(record.id)} style={{ width: '100%', background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                標記已結清
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
