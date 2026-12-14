import { Check } from 'lucide-react'
import type { ImportStep } from '../navigation'

interface ImportStepperProps {
  steps: readonly [string, string, string, string]
  currentStep: ImportStep
  completed: boolean
  disabled: boolean
  onStep: (step: ImportStep) => void
}

export default function ImportStepper({ steps, currentStep, completed, disabled, onStep }: ImportStepperProps) {
  return (
    <nav className="import-stepper" aria-label="Import progress">
      {steps.map((label, index) => (
        <button
          key={label}
          type="button"
          className={`import-stepper-item ${completed || index < currentStep ? 'completed' : index === currentStep ? 'active' : ''}`}
          aria-current={!completed && index === currentStep ? 'step' : undefined}
          disabled={disabled}
          onClick={() => onStep(index as ImportStep)}
        >
          <span className="import-step-number">
            {completed || index < currentStep ? <Check size={15} /> : index + 1}
          </span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
