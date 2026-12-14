import type { StaticImageData } from "next/image";
import contractPreview from "@/docs/design/assets/contract-preview.png";
import flat1 from "@/docs/design/photos/flat-1-79000.jpg";
import type { Flat } from "@/lib/flats";

export interface ContractDocument {
  title: string;
  meta: string;
  preview: StaticImageData;
  previewAlt: string;
}

export const selectedFlat: Flat = {
  id: "flat-1",
  price: 79000,
  rooms: 3,
  area: 81,
  features: "школа 8 мин · парк",
  badges: ["verified", "ai"],
  image: flat1,
  imageAlt: "Светлая квартира с розовой кроватью и паркетом",
};

export const contractDocument: ContractDocument = {
  title: "Договор аренды.pdf",
  meta: "8 страниц · подписан собственником",
  preview: contractPreview,
  previewAlt: "Превью договора аренды",
};

export const aiDisclaimer = "Подсказка ИИ, не юридическая проверка";
export const attentionTitle = "На что обратить внимание:";
export const acknowledgeLabel = "Я ознакомился с договором";
export const backToHomeLabel = "Вернуться на главную";
