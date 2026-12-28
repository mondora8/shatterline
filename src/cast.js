// The riders. Looks only: everyone rides the same physics.
// Bodies and clothes are baked by tools/people (its cast.py holds the outfits).
export const CAST = [
  { id: 'kai', name: 'KAI', full: 'KAI NAKOA', who: 'Man, 24', tag: 0x5b9bff, scarf: 0xff7a1a, shard: [0x2450c8, 0xff7a1a, 0xeef2f8],
    bio: 'Learned balance on reef breaks, then followed winter north.', wear: 'Cobalt two-tone shell, white helmet',
    board: { name: 'TIDEBREAK', kind: 'Round twin', nose: 2.2, tail: 2.2, ink: [0x0b1f5c, 0x2f7bff, 0x7fe3ff, 0xff7a1a] } },
  { id: 'zola', name: 'ZOLA', full: 'ZOLA DUBE', who: 'Woman, 26', tag: 0xffc02e, scarf: 0xd8244f, shard: [0xf0a81c, 0x6c1530, 0xfff1d0],
    bio: 'Dancer first, racer second. Every gate lands on the beat.', wear: 'Gold down puffer, burgundy pants',
    board: { name: 'HIGHLIFE', kind: 'Square-tip twin', nose: 4.5, tail: 4.5, ink: [0x5e162c, 0xf0a81c, 0xfff1d0, 0x17958a] } },
  { id: 'freya', name: 'FREYA', full: 'FREYA LIND', who: 'Woman, 29', tag: 0x3fe0d0, scarf: 0xe2513a, shard: [0xf0eadc, 0x1f8a8c, 0xe2513a],
    bio: 'Third generation mountain guide in her grandmother’s jacket.', wear: 'Retro striped jacket, bobble hat',
    board: { name: 'FJORD 78', kind: 'Directional', nose: 2, tail: 3.6, ink: [0xf0eadc, 0x1f8a8c, 0xe2513a, 0xf0b13c] } },
  { id: 'mateo', name: 'MATEO', full: 'MATEO CRUZ', who: 'Man, 31', tag: 0xff6a4d, scarf: 0xe8d9b8, shard: [0xa8201f, 0x1c1a1e, 0x9a7a4e],
    bio: 'Builds boards all summer so he can break them all winter.', wear: 'Red plaid jacket, cargo pants, beanie',
    board: { name: 'TIMBERLINE', kind: 'Wide pintail', nose: 2, tail: 1.7, wide: 1.07, ink: [0xc08a4e, 0x7a4a24, 0x1d3a2c, 0xa8201f] } },
  { id: 'thabo', name: 'THABO', full: 'THABO MOKOENA', who: 'Man, 27', tag: 0xb8f22c, scarf: 0xb8f22c, shard: [0xa9e026, 0x15181d, 0xf4f7ee],
    bio: 'Sprinter from the Highveld who had never seen snow until he was 20.', wear: 'Volt race jacket, black tech pants',
    board: { name: 'HIGHVELD', kind: 'Stiff race twin', nose: 3.2, tail: 3.2, ink: [0x101318, 0xb8f22c, 0x2b323c, 0xf4f7ee] } },
  { id: 'mei', name: 'MEI', full: 'MEI TANAKA', who: 'Woman, 22', tag: 0xff8fcb, scarf: 0xe55b9a, shard: [0xb79bea, 0xf4a3c8, 0xffffff],
    bio: 'Quiet at the top, fearless by the first cliff.', wear: 'Lilac and pink jacket, pink beanie',
    board: { name: 'PETAL DRIFT', kind: 'Soft twin', nose: 2.4, tail: 2.4, slim: 0.95, ink: [0xb79bea, 0xf4a3c8, 0xffffff, 0xe55b9a] } },
  { id: 'viktor', name: 'VIKTOR', full: 'VIKTOR HALE', who: 'Man, 52', tag: 0x8fd08a, scarf: 0xd98a2b, shard: [0x3d5a3c, 0x26382a, 0xd98a2b],
    bio: 'Has outrun more avalanches than anyone else still riding.', wear: 'Long forest parka, waxed pants',
    board: { name: 'OLD GUARD', kind: 'Swallowtail', nose: 1.9, tail: 'swallow', ink: [0x22382a, 0xd98a2b, 0xe9dfc4, 0x4f7a55] } },
  { id: 'leila', name: 'LEILA', full: 'LEILA HADDAD', who: 'Woman, 28', tag: 0xff7a5c, scarf: 0xff5a44, shard: [0xe9edf2, 0x6d7888, 0xff5a44],
    bio: 'Rode desert dunes for years. Says snow is just colder sand.', wear: 'Snow camo suit with coral trim',
    board: { name: 'DUNE LINE', kind: 'Blunt twin', nose: 3, tail: 3, ink: [0xe9edf2, 0xff5a44, 0x15171c, 0x9aa6b6] } },
];
export const riderIndex = v => (Number.isInteger(v) && v >= 0 && v < CAST.length ? v : -1);
