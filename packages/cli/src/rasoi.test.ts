import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { Bundle } from '@dac/figma-plugin';
import { run } from './index.js';

const project = resolve(import.meta.dirname, '../../../examples/rasoi');
const expectedKeys: Record<string, string> = {
  AmountText: 'ba61f67d9c0aa7cd4b06ddd38fda7fc1bef602c9',
  AppBottomBar: '9c3f13f9d0f724883a15aa0bd1a0865bb37a4cf3',
  AppBottomSheet: '9bbdfa38b304e505105403df2b7234a0fb526d41',
  AppButton: 'c2e5344412371ff4d48e1e315e9548fd5d7f4ddf',
  AppCard: '005fb5d3d011ed82b4a6c3e9f4a9cf5e46ae9c7f',
  AppScaffold: 'a5c1ba1d6040a5ecc0bb65026138cf733bc5e578',
  AppText: 'a26a6650d55036010969ca409d429b4cdc60429a',
  AppTextField: '0699c30819d55a6a90eaf85d03386f03abafb60a',
  AppTopBar: '40bc897301f538e051758baa06496b81f03dd357',
  ApprovalBanner: '765922fc652611ad82a1ab0f6b8fac441ebd4046',
  BillLineRow: 'be954ae73e96102b1df29bba8f487bf184ddd775',
  ChoiceChip: '50bbab2af93d343e673fd823ae986794c018f9ed',
  ConfirmDialog: '6c41b92442f5ed04fd4df64062941fc363d92f41',
  ExpiryChip: '990a37555f2c627bfb2fde5003fedc8e871d6e51',
  FileRow: '1f65218aa97d33dd30a6c09850311e15f986adec',
  MemberAvatar: 'e44810d06955c8135418d406fb6b15e8fb55df05',
  MemberChip: '42712e886315050078a6eb75cd4604f436307a5b',
  NoticeBanner: '5395a6de317b904e11b4e7c2c3bc4ee6609fa66b',
  PantryItemRow: '7e3abc6259d3936581686e7d5c997f6359b3df5d',
  QuantityStepper: '48d7dd897b0ce5780718aa5e78cbd1ee992bc593',
  SplitSelector: '33d7a00fba62259e9876f48b0627edbd29165e4c',
  StateViews: '6ff50cbf1abd238245a42afa084fc089fe479991',
};
const make = () => {
  const out: string[] = [],
    err: string[] = [];
  return {
    out,
    err,
    io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) },
  };
};

test('rasoi checks with 0 errors and 0 warnings', () => {
  const { io, out } = make();
  expect(run(['check', project], io)).toBe(0);
  expect(out.join('\n')).toContain('0 errors, 0 warnings');
});

test('rasoi is formatted', () => {
  const { io } = make();
  expect(run(['fmt', '--check', project], io)).toBe(0);
});

test('rasoi exports a bundle with the published key for every component', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dac-rasoi-'));
  try {
    const file = join(dir, 'bundle.json');
    expect(run(['export', 'figma', project, '-o', file], make().io)).toBe(0);
    const bundle = Bundle.parse(JSON.parse(readFileSync(file, 'utf8')));
    expect(bundle.figmaKeys).toEqual(expectedKeys);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
