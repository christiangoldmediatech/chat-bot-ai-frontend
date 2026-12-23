// Mirrors the backend Prisma enum ServicePriceType.
export type ServicePriceType = 'FIXED' | 'FROM' | 'QUOTE'

export type ServicePromotionStatus =
  | 'NONE'
  | 'DISABLED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'EXPIRED'

export interface Service {
  id: string
  botId: string
  name: string
  slug: string
  description: string
  shortDescription: string | null
  mediaAssetId: string | null
  priceCents: number
  currency: string
  priceType: ServicePriceType
  showPrice: boolean
  isActive: boolean
  sortOrder: number
  durationMinutes: number
  priceFormatted: string
  promoEnabled: boolean
  promoPriceCents: number | null
  promoStartDate: string | null
  promoEndDate: string | null
  promoDescription: string | null
  promoMessage: string | null
  promoMediaAssetId: string | null
  promoPriceFormatted: string | null
  promotionStatus: ServicePromotionStatus
  createdAt: string
  updatedAt: string
}

export interface CreateServiceInput {
  name: string
  slug: string
  description: string
  shortDescription?: string
  priceCents: number
  currency?: string
  priceType?: ServicePriceType
  showPrice?: boolean
  isActive?: boolean
  sortOrder?: number
  durationMinutes?: number
  promoEnabled?: boolean
  promoPriceCents?: number | null
  promoStartDate?: string | null
  promoEndDate?: string | null
  promoDescription?: string | null
  promoMessage?: string | null
}

export type UpdateServiceInput = Partial<CreateServiceInput>
