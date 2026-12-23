import { DashboardDataService } from './dashboard-data.service';

describe('DashboardDataService shared pages', () => {
  const documents = jest.fn();
  const costs = jest.fn();
  const service = new DashboardDataService(
    { readTab: jest.fn().mockResolvedValue({ values: [] }) } as never,
    { summary: jest.fn().mockResolvedValue([]) } as never,
    { listAll: jest.fn() } as never,
    { list: () => [{ id: 'secret-panel' }], layout: () => null } as never,
    { documents } as never,
    { costs } as never,
    { find: () => null } as never,
  );

  it('gives the sales department no 1С money, no goods and none of the director\'s panels', async () => {
    const data = await service.buildSales();

    expect(Object.keys(data).sort()).toEqual(['dynamics', 'layout', 'managers', 'panels', 'returns', 'sales', 'touches', 'updated_at']);
    expect(data).toMatchObject({ panels: [], layout: { tabs: [{ items: ['sales', 'money', 'shifts', 'managers', 'touches', 'returns'] }] } });
    expect(documents).not.toHaveBeenCalled();
    expect(costs).not.toHaveBeenCalled();
  });
});
