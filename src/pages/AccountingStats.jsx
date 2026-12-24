import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

const COMMISSION_RATE = 0.15

function fmtMoney(n) {
  return '$' + Math.round(n).toLocaleString()
}

function fmtDate(dateStr) {
  if (!dateStr) return ''
  const [, m, d] = dateStr.split('-')
  return `${parseInt(m)}/${parseInt(d)}`
}

const box = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: 16 }
const tile = { border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }
const tileLabel = { fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }
const tileValue = { fontSize: 22, fontWeight: 700, color: 'var(--text-primary)' }
const cols = { display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 64px 92px', gap: 6, alignItems: 'center' }

// 一個展覽公司一列，點開看每一場
function CompanyRow({ name, shows, mainLabel, mainValue, maxValue, avg, exp, rowValue, last }) {
  const [open, setOpen] = useState(false)
  const best = Math.max(...shows.map(rowValue))
  return (
    <div style={{ borderBottom: last ? 'none' : '1px solid var(--border)', padding: '10px 0' }}>
      <div onClick={() => setOpen(v => !v)} style={{ ...cols, fontSize: 14, cursor: 'pointer', userSelect: 'none' }}>
        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{open ? '▾' : '▸'} {name}</span>
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
            {mainLabel(mainValue)} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>／{shows.length} 場</span>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: 'var(--bg)', marginTop: 4 }}>
            <div style={{ width: `${maxValue ? Math.max(4, mainValue / maxValue * 100) : 0}%`, height: 6, borderRadius: 3, background: 'var(--blue)' }} />
          </div>
        </div>
        <span style={{ textAlign: 'right', color: 'var(--text-primary)' }}>{avg}</span>
        <span style={{ textAlign: 'right', color: 'var(--text-primary)' }}>{fmtMoney(exp)}</span>
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', margin: '8px 0 0 14px', fontSize: 13 }}>
          {shows.map((s, i) => {
            const v = rowValue(s)
            const isBest = shows.length > 1 && v === best && v > 0
            return (
              <div key={s.record.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: i === shows.length - 1 ? 'none' : '1px solid var(--border)' }}>
                <span style={{ width: 44, color: 'var(--text-secondary)', flexShrink: 0 }}>{fmtDate(s.record.start_date)}</span>
                <span style={{ flex: 1, minWidth: 0, color: 'var(--text-primary)' }}>
                  {s.record.title}
                  {!s.record.is_settled && (
                    <span style={{ fontSize: 11, color: 'var(--orange)', border: '1px solid var(--orange)', borderRadius: 10, padding: '0 6px', marginLeft: 6, whiteSpace: 'nowrap' }}>未結清</span>
                  )}
                </span>
                <span style={{ whiteSpace: 'nowrap', fontWeight: isBest ? 700 : 400, color: isBest ? 'var(--blue)' : 'var(--text-primary)' }}>
                  {mainLabel(v)}{isBest ? ' 最高' : ''}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function groupByCompany(shows) {
  const map = {}
  shows.forEach(s => {
    const c = s.record.company || '未填公司'
    if (!map[c]) map[c] = []
    map[c].push(s)
  })
  Object.values(map).forEach(list => list.sort((a, b) => a.record.start_date.localeCompare(b.record.start_date)))
  return map
}

export default function AccountingStats({ records, daily, expenses }) {
  const years = [...new Set(records.map(r => r.year))].sort((a, b) => a - b)
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(years.includes(currentYear) ? currentYear : years[years.length - 1])
  const [petSales, setPetSales] = useState([])

  useEffect(() => {
    const petIds = records.filter(r => r.kind === 'pet').map(r => r.id)
    if (!petIds.length) { setPetSales([]); return }
    supabase.from('pet_expo_sales').select('record_id, total, no_commission').in('record_id', petIds)
      .then(({ data }) => setPetSales(data ?? []))
  }, [records])

  const yearRecords = records.filter(r => r.year === year)
  const expOf = id => expenses.filter(e => e.record_id === id).reduce((s, e) => s + (e.amount || 0), 0)

  // 旅遊展：張數＋支出
  const travel = yearRecords.filter(r => r.kind !== 'pet').map(r => {
    const d = daily.filter(x => x.record_id === r.id)
    const cash = d.reduce((s, x) => s + (x.cash_count || 0), 0)
    const card = d.reduce((s, x) => s + (x.card_count || 0), 0)
    return { record: r, cash, card, count: cash + card, exp: expOf(r.id) }
  })
  const tCash = travel.reduce((s, x) => s + x.cash, 0)
  const tCard = travel.reduce((s, x) => s + x.card, 0)
  const tExp = travel.reduce((s, x) => s + x.exp, 0)
  const travelGroups = Object.entries(groupByCompany(travel))
    .map(([name, shows]) => ({ name, shows, count: shows.reduce((s, x) => s + x.count, 0), exp: shows.reduce((s, x) => s + x.exp, 0) }))
    .sort((a, b) => b.count - a.count)
  const travelMax = Math.max(0, ...travelGroups.map(g => g.count))

  // 寵物展：營業額＋抽成＋支出
  const pet = yearRecords.filter(r => r.kind === 'pet').map(r => {
    const sales = petSales.filter(s => s.record_id === r.id)
    const revenue = sales.reduce((s, x) => s + (x.total || 0), 0)
    const commission = Math.round(sales.filter(x => !x.no_commission).reduce((s, x) => s + (x.total || 0), 0) * COMMISSION_RATE)
    return { record: r, revenue, commission, exp: expOf(r.id) }
  })
  const pRevenue = pet.reduce((s, x) => s + x.revenue, 0)
  const pCommission = pet.reduce((s, x) => s + x.commission, 0)
  const pExp = pet.reduce((s, x) => s + x.exp, 0)
  const petGroups = Object.entries(groupByCompany(pet))
    .map(([name, shows]) => ({ name, shows, revenue: shows.reduce((s, x) => s + x.revenue, 0), exp: shows.reduce((s, x) => s + x.exp, 0) }))
    .sort((a, b) => b.revenue - a.revenue)
  const petMax = Math.max(0, ...petGroups.map(g => g.revenue))

  const header = (a, b, c) => (
    <div style={{ ...cols, fontSize: 12, color: 'var(--text-secondary)', paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
      <span>公司</span><span>{a}</span><span style={{ textAlign: 'right' }}>{b}</span><span style={{ textAlign: 'right' }}>{c}</span>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {years.map(y => (
          <button key={y} onClick={() => setYear(y)} style={{
            flex: 1, height: 44, borderRadius: 10, fontSize: 15, fontWeight: 700, cursor: 'pointer',
            border: `1px solid ${y === year ? 'var(--text-primary)' : 'var(--border)'}`,
            background: y === year ? 'var(--text-primary)' : 'var(--card)',
            color: y === year ? 'var(--card)' : 'var(--text-secondary)',
          }}>{y}</button>
        ))}
      </div>

      {travel.length > 0 && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
            <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>旅遊展</span>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{year} 年共 {travel.length} 場</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 14 }}>
            <div style={tile}>
              <div style={tileLabel}>全年總張數</div>
              <div style={{ ...tileValue, color: 'var(--blue)' }}>{(tCash + tCard).toLocaleString()}<span style={{ fontSize: 12, fontWeight: 500 }}> 張</span></div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>現金 {tCash.toLocaleString()}｜刷卡 {tCard.toLocaleString()}</div>
            </div>
            <div style={tile}>
              <div style={tileLabel}>支出總計</div>
              <div style={tileValue}>{fmtMoney(tExp)}</div>
            </div>
          </div>
          <div style={{ ...tileLabel, marginBottom: 6 }}>各展覽公司（點開看每一場）</div>
          {header('張數', '平均/場', '支出')}
          {travelGroups.map((g, i) => (
            <CompanyRow key={`${year}-${g.name}`} name={g.name} shows={g.shows}
              mainLabel={v => `${v.toLocaleString()} 張`} mainValue={g.count} maxValue={travelMax}
              avg={Math.round(g.count / g.shows.length).toLocaleString()} exp={g.exp}
              rowValue={s => s.count} last={i === travelGroups.length - 1} />
          ))}
        </div>
      )}

      {pet.length > 0 && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
            <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>寵物展</span>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{year} 年共 {pet.length} 場</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 14 }}>
            <div style={tile}>
              <div style={tileLabel}>營收總計</div>
              <div style={{ ...tileValue, fontSize: 18, color: 'var(--green)' }}>{fmtMoney(pRevenue)}</div>
            </div>
            <div style={tile}>
              <div style={tileLabel}>抽成</div>
              <div style={{ ...tileValue, fontSize: 18 }}>{fmtMoney(pCommission)}</div>
            </div>
            <div style={tile}>
              <div style={tileLabel}>支出總計</div>
              <div style={{ ...tileValue, fontSize: 18 }}>{fmtMoney(pExp)}</div>
            </div>
          </div>
          <div style={{ ...tileLabel, marginBottom: 6 }}>各展覽公司（點開看每一場）</div>
          {header('營收', '', '支出')}
          {petGroups.map((g, i) => (
            <CompanyRow key={`${year}-${g.name}`} name={g.name} shows={g.shows}
              mainLabel={v => fmtMoney(v)} mainValue={g.revenue} maxValue={petMax}
              avg="" exp={g.exp}
              rowValue={s => s.revenue} last={i === petGroups.length - 1} />
          ))}
        </div>
      )}

      {travel.length === 0 && pet.length === 0 && (
        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 48 }}>這一年沒有帳務資料</p>
      )}
    </div>
  )
}
