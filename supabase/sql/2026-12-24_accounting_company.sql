-- 帳務紀錄加「展覽公司」欄位，供年度統計依公司分組
alter table accounting_records add column if not exists company text;

-- 舊資料依標題括號補上公司
update accounting_records set company = substring(title from '[(（]([^)）]*)[)）]') where company is null;
update accounting_records set company = '威典' where company = '威點';
update accounting_records set company = '上聯' where company = '上聯年貨展';
update accounting_records set company = '展昭' where kind = 'pet' and title = '高雄展覽館' and company is null;
