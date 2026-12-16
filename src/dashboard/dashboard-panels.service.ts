import { Injectable } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { DashboardPanel } from './dashboard-panel.types';
import type { DashboardLayout } from './dashboard-layout';

import { AppConfigService } from '../config/app-config.service';
import { DEFAULT_LAYOUT } from './dashboard-layout';

export const PANEL_LIMITS = { panels: 60, columns: 12, rows: 1000, text: 120, note: 500, id: /^[a-z0-9][a-z0-9-]{0,39}$/ };
const CHARTS = ['table', 'line', 'bar'];

/** What a caller may send; checked here, since it comes from a model. Returns the error text or the clean panel. */
export function checkPanel(raw: { [key: string]: unknown }): string | Omit<DashboardPanel, 'updatedAt'> {
  const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const id = text(raw.id, 40);
  if (!PANEL_LIMITS.id.test(id)) return 'id: latin lowercase letters, digits and dashes, up to 40 (e.g. "ads-daily")';
  const tab = text(raw.tab, 40);
  const title = text(raw.title, PANEL_LIMITS.text);
  if (!tab || !title) return 'tab and title are required';
  if (typeof raw.chart !== 'string' || !CHARTS.includes(raw.chart)) return 'chart must be table, line or bar';
  const columns = Array.isArray(raw.columns) ? raw.columns.map((column) => text(column, 60)) : [];
  if (columns.length < 1 || columns.length > PANEL_LIMITS.columns || columns.some((column) => !column)) return `columns: 1 to ${PANEL_LIMITS.columns} non-empty names`;
  const rows = checkRows({ rows: raw.rows, width: columns.length });
  if (typeof rows === 'string') return rows;
  return { id, tab, title, chart: raw.chart as DashboardPanel['chart'], columns, rows, note: text(raw.note, PANEL_LIMITS.note) };
}

export function checkRows(params: { rows: unknown; width: number }): string | DashboardPanel['rows'] {
  if (!Array.isArray(params.rows) || params.rows.length > PANEL_LIMITS.rows) return `rows: a list of up to ${PANEL_LIMITS.rows} rows`;
  const cell = (value: unknown): string | number | null => (typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' ? value.slice(0, PANEL_LIMITS.text) : value === null ? '' : null);
  const rows = params.rows.map((row) => (Array.isArray(row) ? row.slice(0, params.width).map(cell) : null));
  if (rows.some((row) => row === null || row.some((value) => value === null))) return 'every row is a list of numbers or texts, in the order of columns';
  return rows as DashboardPanel['rows'];
}

/**
 * Panels added through ChatGPT (2026-12-15: the director talks to ChatGPT and wants it to add ad figures and new tabs) and
 * the page's tab layout (2026-12-16: the director's assistant arranges the tabs itself). Two JSON files in the bot data
 * folder; only this store writes, never 1С or the business sheets.
 */
@Injectable()
export class DashboardPanelsService {
  constructor(private readonly appConfig: AppConfigService) {}

  list(): DashboardPanel[] {
    const file = this.file();
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as DashboardPanel[]) : [];
  }

  /** Creates the panel or replaces the one with the same id. */
  save(panel: Omit<DashboardPanel, 'updatedAt'>): string | DashboardPanel {
    const panels = this.list();
    const others = panels.filter((item) => item.id !== panel.id);
    if (others.length >= PANEL_LIMITS.panels) return `at most ${PANEL_LIMITS.panels} panels; delete one first`;
    const saved = { ...panel, updatedAt: new Date().toISOString() };
    this.write([...others, saved]);
    return saved;
  }

  /** Adds rows; a row whose first cell equals an existing row's first cell (a date, a campaign) replaces that row. */
  addRows(params: { id: string; rows: DashboardPanel['rows'] }): string | DashboardPanel {
    const panel = this.list().find((item) => item.id === params.id);
    if (!panel) return `no panel "${params.id}"`;
    const keys = new Set(params.rows.map((row) => String(row[0])));
    const rows = [...panel.rows.filter((row) => !keys.has(String(row[0]))), ...params.rows];
    if (rows.length > PANEL_LIMITS.rows) return `a panel holds at most ${PANEL_LIMITS.rows} rows`;
    return this.save({ ...panel, rows });
  }

  remove(id: string): boolean {
    const panels = this.list();
    if (!panels.some((item) => item.id === id)) return false;
    this.write(panels.filter((item) => item.id !== id));
    return true;
  }

  /** The saved tab layout, or everything on «Главная» when none is saved. */
  layout(): DashboardLayout {
    const file = this.file('layout.json');
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as DashboardLayout) : DEFAULT_LAYOUT;
  }

  /** Saves a layout already checked with checkLayout. */
  saveLayout(layout: DashboardLayout): DashboardLayout {
    this.writeJson('layout.json', layout);
    return layout;
  }

  resetLayout(): DashboardLayout {
    rmSync(this.file('layout.json'), { force: true });
    return DEFAULT_LAYOUT;
  }

  private write(panels: DashboardPanel[]): void {
    this.writeJson('panels.json', panels);
  }

  private writeJson(name: string, value: unknown): void {
    const file = this.file(name);
    mkdirSync(join(this.appConfig.getBotDataDir(), 'dashboard'), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 1));
    renameSync(`${file}.tmp`, file);
  }

  private file(name = 'panels.json'): string {
    return join(this.appConfig.getBotDataDir(), 'dashboard', name);
  }
}
