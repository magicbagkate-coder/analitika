/** A panel ChatGPT (or the director through it) adds to the page: a table or a chart, on a tab of its own. */
export type DashboardPanel = {
  id: string;
  tab: string;
  title: string;
  /** line / bar: the first column is the x axis, every other column a series of numbers. */
  chart: 'table' | 'line' | 'bar';
  columns: string[];
  rows: Array<Array<string | number>>;
  note: string;
  updatedAt: string;
};
