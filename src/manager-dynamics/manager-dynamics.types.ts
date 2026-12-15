/** What a screenshot of the managers' figures holds, as the recognising model reads it. */
export type DynamicsTable = {
  /** The period the figures are for, as written on the screenshot («01–15.12», «грудень»); empty if not shown. */
  period: string;
  title: string;
  columns: string[];
  rows: Array<{ manager: string; values: string[] }>;
  /** Whatever the model could not read for sure. */
  doubts: string;
};

/** One figure in the sheet: long format, so any screenshot layout fits and the dashboard can pivot it. */
export type DynamicsRow = [receivedAt: string, period: string, title: string, manager: string, metric: string, value: string, number: string, imageId: string];
