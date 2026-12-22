import { getFeed, getNearby, getSighting } from '@/api/sightings';
import { supabase } from '@/lib/supabase';

jest.mock('@/constants/demo', () => ({ SHOW_DEMO_CONTENT: false }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

const demo = { id: '180525a3-1d9d-4ac5-a6ae-c27463fdc9cb', created_at: '2026-09-01' };
const real = {
  id: '12345678-1234-1234-1234-123456789abc',
  reporter_id: null,
  created_at: '2026-10-01',
};

test('release feed skips seed rows while retaining the original next-page cursor', async () => {
  const query = {
    select: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue({ data: [real, demo], error: null }),
  };
  (supabase.from as jest.Mock).mockReturnValue(query);
  expect(await getFeed(undefined, undefined, 2)).toEqual({
    items: [real],
    nextCursor: demo.created_at,
  });
});

test('release map and direct links omit demo cats even after a title change', async () => {
  const rpc = supabase.rpc as jest.Mock;
  rpc.mockResolvedValueOnce({ data: [{ ...demo, title: 'New title' }, real], error: null });
  expect(await getNearby({ lat: 10, lng: 20, radiusM: 500 })).toEqual([real]);
  await expect(getSighting(demo.id.toUpperCase())).rejects.toThrow('unavailable');
  expect(rpc).toHaveBeenCalledTimes(1);
});
