-- 頻率限制的計數器，以及每月 AI 花費累計（單位：百萬分之一新台幣）。不存學生的話。
CREATE TABLE IF NOT EXISTS rates (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rates_expiry ON rates(expires);
CREATE TABLE IF NOT EXISTS budget (month TEXT PRIMARY KEY, reserved INTEGER NOT NULL);
