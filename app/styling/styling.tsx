import {
  AirplaneIcon,
  ArrowSquareOutIcon,
  BankIcon,
  BedIcon,
  BellIcon,
  BellSlashIcon,
  CalendarIcon,
  CameraIcon,
  CarIcon,
  CaretLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  DownloadSimpleIcon,
  FileTextIcon,
  ForkKnifeIcon,
  LinkIcon,
  MapPinIcon,
  PackageIcon,
  PaletteIcon,
  PlusIcon,
  ShoppingBagIcon,
  SparkleIcon,
  StarIcon,
  TicketIcon,
  TrainIcon,
  TrashIcon,
  TreeIcon,
  UsersIcon,
  WalletIcon,
  WineIcon,
  XCircleIcon,
} from "@phosphor-icons/react";

import { PlaceType, StoredPlace, ShoppingData } from "../types";
export const iconMap: Record<string, any> = {
  flight: AirplaneIcon,
  hotel: BedIcon,
  eat: ForkKnifeIcon,
  visit: MapPinIcon,
  activity: ClockIcon,
  custom: StarIcon,
  transport: TrainIcon,
  landmark: BankIcon,
  "day-trip": CarIcon,
  shopping: ShoppingBagIcon,
  experience: StarIcon,
  nature: TreeIcon,
  entertainment: TicketIcon,
  culture: PaletteIcon,
  nightlife: WineIcon,
};

export const categoryIcons: Record<string, any> = {
  eat: ForkKnifeIcon,
  landmark: BankIcon,
  "day-trip": CarIcon,
  shopping: ShoppingBagIcon,
  experience: StarIcon,
  nature: TreeIcon,
  entertainment: TicketIcon,
  culture: PaletteIcon,
  nightlife: WineIcon,
  visit: MapPinIcon,
};

export const CATEGORY_COLORS: Record<string, string> = {
  eat: "#b87a3d",         // Caramel / Ochre
  landmark: "#5c7080",    // Steel Blue
  "day-trip": "#826b7a",  // Dusty Mauve
  shopping: "#b36666",    // Faded Brick / Rose
  experience: "#4b7f75",  // Muted Pine / Deep Teal
  nature: "#6b8259",      // Sage Green
  nightlife: "#455b7d",   // Denim Blue
  visit: "#6e6b66"        // Warm Charcoal
};
// Map categories for the UI sub-nav
export const PLACE_CATEGORIES: { id: PlaceType | "all"; label: string }[] = [
  { id: "all", label: "All Places" },
  { id: "eat", label: "Food & Drink" },
  { id: "landmark", label: "Landmarks" },
  { id: "day-trip", label: "Areas / Day Trips" },
  { id: "shopping", label: "Shopping" },
  { id: "experience", label: "Experiences" },
  { id: "nature", label: "Nature" },
  { id: "nightlife", label: "Nightlife" },
];