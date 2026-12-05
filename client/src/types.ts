export interface Appointment {
  id: string
  reference: string
  customerName: string
  customerPhone: string
  customerEmail: string | null
  address: string
  postalCode: string
  applianceType: string
  applianceBrand: string | null
  symptoms: string
  serviceId: string
  slotStart: string
  slotEnd: string
  status: string
  createdAt: string
  updatedAt: string
  service: {
    id: string
    name: string
    description: string | null
    active: boolean
  }
}

export interface ConversationState {
  stage: string
  data: any
  context?: any
}

export interface ChatResponse {
  response: string
  state: ConversationState
  context?: any
}
