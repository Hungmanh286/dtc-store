import type { IAuthModuleService, ICustomerModuleService } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"

export type ChangeCustomerPasswordInput = {
  customer_id: string
  current_password: string
  new_password: string
}

// The emailpass provider keys the identity by email, so the customer's
// email is the link between the logged-in customer and their credentials.
const retrieveCustomerEmailStep = createStep(
  "retrieve-customer-email",
  async (customerId: string, { container }) => {
    const customerService: ICustomerModuleService = container.resolve(Modules.CUSTOMER)
    const customer = await customerService.retrieveCustomer(customerId, {
      select: ["id", "email"],
    })

    if (!customer.email) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "This customer has no email, so a password cannot be changed.",
      )
    }

    return new StepResponse(customer.email)
  },
)

type CredentialsInput = {
  customer_id: string
  email: string
  current_password: string
}

const verifyCurrentPasswordStep = createStep(
  "verify-current-password",
  async (input: CredentialsInput, { container }) => {
    const authService: IAuthModuleService = container.resolve(Modules.AUTH)
    const result = await authService.authenticate("emailpass", {
      body: { email: input.email, password: input.current_password },
    })

    // The identity must belong to the same customer: never trust the email alone.
    const linkedCustomerId = result.authIdentity?.app_metadata?.customer_id

    if (!result.success || linkedCustomerId !== input.customer_id) {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Current password is incorrect.",
      )
    }

    return new StepResponse(undefined)
  },
)

type UpdatePasswordInput = {
  email: string
  new_password: string
}

const updatePasswordStep = createStep(
  "update-password",
  async (input: UpdatePasswordInput, { container }) => {
    const authService: IAuthModuleService = container.resolve(Modules.AUTH)
    const result = await authService.updateProvider("emailpass", {
      entity_id: input.email,
      password: input.new_password,
    })

    if (!result.success) {
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        result.error ?? "Could not update the password.",
      )
    }

    return new StepResponse(undefined)
  },
)

export const changeCustomerPasswordWorkflow = createWorkflow(
  "change-customer-password",
  (input: ChangeCustomerPasswordInput) => {
    const email = retrieveCustomerEmailStep(input.customer_id)

    verifyCurrentPasswordStep({
      customer_id: input.customer_id,
      email,
      current_password: input.current_password,
    })

    updatePasswordStep({ email, new_password: input.new_password })

    return new WorkflowResponse({ success: true })
  },
)
