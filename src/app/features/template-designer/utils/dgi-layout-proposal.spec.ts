import { createReportStartingPoint } from '../data/blank-report';
import { proposeClippedElementFit, proposeRecipeLayout } from './dgi-layout-proposal';
import type { RuleResult } from './static-fiscal-rules';

describe('DGI layout proposals', () => {
  for (const profile of ['dgi-a4', 'dgi-ticket-80'] as const) {
    it('restores only the original geometry of editable elements in ' + profile, () => {
      const base = createReportStartingPoint(profile);
      const [issuer, locked] = base.sections.header.elements;
      const original = { ...issuer.position };
      issuer.size = { height: issuer.size.height, width: issuer.size.width };
      issuer.position = { ...original, x: original.x + 1 };
      issuer.style = { ...issuer.style, backgroundColor: '#226644' };
      locked.position = { ...locked.position, x: locked.position.x + 2 };
      locked.locked = true;
      const custom = { ...structuredClone(issuer), id: 'custom-field', name: 'Campo agregado' };
      base.sections.header.elements.push(custom);

      const proposal = proposeRecipeLayout(base, 'header');
      expect(proposal?.changes.map(change => change.id)).toEqual([issuer.id]);
      const restored = proposal?.candidate.sections.header.elements[0];
      expect(restored).toEqual({ ...issuer, position: original });
      expect(JSON.stringify(restored?.size)).toBe(JSON.stringify(issuer.size));
      expect(proposal?.candidate.sections.header.elements[1]).toEqual(locked);
      expect(proposal?.candidate.sections.header.elements.at(-1)).toEqual(custom);
      expect(proposal?.candidate.sections.footer).toEqual(base.sections.footer);
      expect(issuer.position.x).toBe(original.x + 1);
    });
  }

  it('leaves historical templates and ambiguous element IDs without a restoration proposal', () => {
    expect(proposeRecipeLayout(createReportStartingPoint('example'), 'header')).toBeUndefined();
    const base = createReportStartingPoint('dgi-a4');
    const element = base.sections.header.elements[0];
    element.position.x += 1;
    base.sections.header.elements.push({ ...element, name: 'ID repetido' });
    expect(proposeRecipeLayout(base, 'header')).toBeUndefined();
  });

  it('proposes fitting an authored box when clipping is confirmed and leaves protected boxes alone', () => {
    const base = createReportStartingPoint('dgi-a4');
    const element = base.sections.header.elements[0];
    element.size = { width: 195, height: 13 };
    element.position = { x: -2, y: 56 };
    const finding: RuleResult = {
      id: 'TEC-CLIP', ruleId: 'TEC-CLIP', findingId: 'clip', category: 'technical',
      severity: 'error', output: 'browser', status: 'fail', page: 1, evidenceIds: ['box'],
      title: '', message: '', action: '', source: '', reference: '', elements: [{ id: element.id, section: 'header' }]
    };
    const proposal = proposeClippedElementFit(base, finding);
    expect(proposal?.changes[0]).toEqual({
      id: element.id, name: element.name, position: { x: 0, y: 53 }, size: { width: 190, height: 13 }
    });
    expect(proposeClippedElementFit(base, { ...finding, status: 'pending' })).toBeUndefined();
    expect(proposeClippedElementFit(base, { ...finding, ruleId: 'TEC-OVERLAP' })).toBeUndefined();
    element.locked = true;
    expect(proposeClippedElementFit(base, finding)).toBeUndefined();
  });
});
