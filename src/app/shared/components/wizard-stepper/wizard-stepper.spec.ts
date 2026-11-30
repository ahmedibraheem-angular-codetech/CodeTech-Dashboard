import { TestBed } from '@angular/core/testing';

import { WizardStepper, type WizardStepItem } from './wizard-stepper';

const STEPS: WizardStepItem[] = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' },
  { id: 'd', label: 'D' },
];

describe('WizardStepper', () => {
  function render(inputs: { active: number; passed?: number; reachable?: number }) {
    const fixture = TestBed.createComponent(WizardStepper);
    fixture.componentRef.setInput('steps', STEPS);
    fixture.componentRef.setInput('active', inputs.active);
    if (inputs.passed !== undefined) {
      fixture.componentRef.setInput('passed', inputs.passed);
    }
    if (inputs.reachable !== undefined) {
      fixture.componentRef.setInput('reachable', inputs.reachable);
    }
    fixture.detectChanges();
    const picked: number[] = [];
    fixture.componentInstance.picked.subscribe((index) => picked.push(index));
    const buttons = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.wizard__step',
      ),
    ];
    return { buttons, picked };
  }

  it('only allows earlier steps by default', () => {
    const { buttons, picked } = render({ active: 1, passed: 2 });
    expect(buttons.map((button) => button.disabled)).toEqual([false, false, true, true]);
    buttons[0]!.click();
    buttons[2]!.click();
    expect(picked).toEqual([0]);
  });

  it('allows steps up to the reachable index when opted in', () => {
    const { buttons, picked } = render({ active: 1, passed: 1, reachable: 2 });
    expect(buttons.map((button) => button.disabled)).toEqual([false, false, false, true]);
    buttons[2]!.click();
    buttons[3]!.click();
    expect(picked).toEqual([2]);
  });
});
