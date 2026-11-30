import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Step, StepList, Stepper } from 'primeng/stepper';

export interface WizardStepItem {
  id: string;
  label: string;
  labelKey?: string;
}

@Component({
  selector: 'app-wizard-stepper',
  imports: [Stepper, StepList, Step],
  templateUrl: './wizard-stepper.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WizardStepper {
  readonly steps = input.required<readonly WizardStepItem[]>();
  readonly active = input.required<number>();

  readonly passed = input(-1);
  /** Furthest step that may be picked ahead of the active one; by default only earlier steps. */
  readonly reachable = input(-1);
  readonly picked = output<number>();

  protected done(index: number): boolean {
    return index <= this.passed() && index !== this.active();
  }

  protected locked(index: number): boolean {
    return index > Math.max(this.active(), this.reachable());
  }

  protected choose(index: number): void {
    if (this.locked(index)) {
      return;
    }
    this.picked.emit(index);
  }
}
