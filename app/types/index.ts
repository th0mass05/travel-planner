export type TransportData = {
  type: string;
  code?: string;
  departure: string;
  arrival: string;
  date?: string;
  time?: string;
  price?: string;
  link?: string;
  details?: string;
  status?: "potential" | "confirmed";
  arrivalDate?: string;
  arrivalTime?: string;

};

export type DocumentData = {
  id: number;
  name: string;
  category: "Tickets" | "Reservations" | "Insurance" | "ID" | "Other";
  fileUrl: string;      // Base64 string of the file
  fileName: string;     // Original filename (e.g., "flight-ticket.pdf")
  fileType: string;     // MIME type (e.g., "application/pdf")
  createdByUid?: string | null;
  createdAt?: string;
};

export type StoredTransport = TransportData & {
  id:number;
  createdByUid?:string|null;
  createdAt?:string;
  cost?:string;
  price?: string | number; 
  paidBy?:{uid:string,amount:number}[];
};


export type PlaceType = 
  | "eat" 
  | "visit" 
  | "day-trip" 
  | "landmark" 
  | "shopping" 
  | "experience" 
  | "nature" 
  | "nightlife";


// Who to credit for a suggested photo. Uploaded photos have none.
export type PhotoCreditData = {
  source: "unsplash" | "website";
  name: string;
  link: string;
};

export type PhotoSuggestion = {
  id: string;
  url: string;
  thumb: string;
  alt: string;
  credit: PhotoCreditData;
  downloadLocation?: string; // Unsplash only: called when the photo is used
};

export type PlaceData = {
  imageCredit?: PhotoCreditData | null;
  id: number;              
  name: string;
  description: string;
  address: string;

  rating?: string;        
  imageUrl?: string;       
  link?: string;         

  visited: boolean;
  confirmed?: boolean;
  createdAt?: string;  
  createdByUid?: string | null;
  googleMapsUrl?: string;
  locationPath?: string[];
  lat?: number;
  lng?: number;
};


export type PhotoData = {
  url: string;         
  caption: string;
  date: string;        
  location: string;
  createdByUid?: string | null;
};

export type FlightData = {
  airline: string;
  flightNumber: string;
  departure: string;
  arrival: string;

  date: string;
  time: string;

  arrivalDate?: string;
  arrivalTime?: string;
  duration?: string;

  returnDate?: string;
  returnTime?: string;

  link?: string;
  status: string;

  price?: string;
  details?: string;
  createdAt?: string;
  createdByUid?: string | null;
};



export type HotelData = {
  id?: number;
  name: string;
  address: string;
  checkIn: string;
  checkOut: string;
  confirmationNumber: string;
  link: string;
  status: "potential" | "confirmed";
  price?: string;      // NEW
  details?: string;    // NEW
  createdByUid?: string | null;
  createdAt?: string;
  googleMapsUrl?: string;

};


export type PackingData = {
  category: string;
  item: string;
  packed?: boolean;
  createdByUid?: string | null;
  createdAt?: string;
};

export type ShoppingData = {
  id?: number;
  bought?: boolean;
  item: string;
  category: string;
  link?: string;
  notes?: string;
  linkedPlaces?: { id: number; name: string }[];
  createdByUid?: string | null;
  createdAt?: string;
  imageUrl?: string;
};


export type ActivityData = {
  time: string;
  activity: string;
  location: string;
  notes?: string;
  iconType: string;
  createdAt?: string;
};

export type View = "home" | "trip";

export type TripStatus = "upcoming" | "ongoing" | "completed";

export type PhotoPosition = { x: number; y: number }; // Which part of a cropped photo shows, in percent

export type TripHeaderChange = { headerImageUrl: string; headerPosition: PhotoPosition; headerCredit: PhotoCreditData | null };

export type TripFormData = Partial<TripHeaderChange> & { // Without a headerImageUrl, the header uses imageUrl
  imagePosition?: PhotoPosition; // On the All Journeys card
  destination: string;
  country: string;
  year: number;
  tagline: string;
  startDate: string;
  endDate: string;
  status: TripStatus;
  imageUrl: string;
  bgGradient: string;
};

// Add this near your other types
export type TripSegment = {
  id: string;
  location: string;
  startDate: string; 
  endDate: string;   
  color: string;     
};

// Update TripData
export type TripData = TripFormData & {
  id: number;
  createdAt: string;
  ownerId: string;
  members: string[];
  createdByUid?: string | null;
  segments?: TripSegment[];
  invites?: string[]; 
  isPendingInvite?: boolean; 
  globe?: { lat: number; lng: number; query: string }; // Where it sits on the home page globe, and what was looked up
};

export type StoredFlight = FlightData & { 
  id: number;
  cost?: string | number;               
  price?: string | number;              
  paidBy?: { uid: string; amount: number }[]; 
};

export type StoredHotel = HotelData & { 
  id: number;
  cost?: string | number;  
  price?: string | number; 
  paidBy?: { uid: string; amount: number }[]; 
};
export type StoredPacking = PackingData & { id: number; packed: boolean };

export type ScrapbookEntry = {
  id: number;
  day: number;
  title: string;
  date: string;
  content: string;
};

export type ScrapbookTabProps = {
  trip: TripData;
};

export type TrailMode = "walk" | "train" | "road" | "flight" | "ferry";
export type LabelPosition = "below" | "right" | "above" | "left";

// One journal page. It only stores what people changed; the rest of the page is
// worked out from the itinerary, places and photos each time.
export type JournalStopChange = { x?: number; y?: number; side?: "left" | "right"; label?: LabelPosition; hidden?: boolean };
export type JournalPhotoChange = { x?: number; y?: number; w?: number; rot?: number; z?: number; to?: string | null; hidden?: boolean };
export type JournalIconChange = { x?: number; y?: number; w?: number; rot?: number }; // x and y are from its automatic position
export type JournalImage = {
  url: string; x: number; y: number; w: number; rot: number; z: number; framed: boolean; ratio: number; hidden?: boolean;
};
export type JournalText = { text: string; x: number; y: number; size: number; rot: number; hidden?: boolean };
export type JournalDoc = {
  date: string;
  stops?: Record<string, JournalStopChange>;
  photos?: Record<string, JournalPhotoChange>;
  images?: Record<string, JournalImage>;
  modes?: Record<string, TrailMode>;
  icons?: Record<string, JournalIconChange>; // Vehicle pictures, by trail
  texts?: Record<string, JournalText>;
};
export type JournalPatch = Omit<JournalDoc, "date" | "images" | "texts"> & {
  images?: Record<string, Partial<JournalImage>>;
  texts?: Record<string, Partial<JournalText>>;
};

export type StoredPlace = PlaceData & {
  id: number;
  category: PlaceType;
  createdByUid?: string | null;
  createdAt?: string;
  cost?: number;
  price?: string | number; 
  paidBy?: {
    uid: string;
    amount: number;}[]
};

export type PlacesTabProps = {
  tripId: number;
  country: string;
};

export type PhotosTabProps = {
  tripId: number;
};

export type DocumentDialogProps = {
  onClose: () => void;
  onAdd: (data: Omit<DocumentData, "id" | "createdAt" | "createdByUid">) => void;
};

export type PlaceFormData = {
  imageCredit?: PhotoCreditData | null;
  name: string;
  description: string;
  address: string;
  rating: string;
  imageUrl: string;
  link: string;
  visited: boolean;
  googleMapsUrl?: string;
  category: PlaceType;
  locationPath?: string[]; 
  lat?: number;
  lng?: number;
};

export type PlaceDialogProps = {
  tripId: number;
  onClose: () => void;
  onAdd: (data: PlaceFormData) => void;
  initialData?: PlaceFormData;
  initialCategory?: PlaceType;
  initialLocationPath?: string[];
  allPlaces?: StoredPlace[];
};

export type PhotoDialogProps = {
  onClose: () => void;
  onAdd: (data: PhotoData, file: File) => void;
};

export type FlightDialogProps = {
  tripId?: number;
  onClose: () => void;
  onAdd: (data: FlightData) => void;
  initialData?: FlightData; // optional, used for edit mode
  defaultDate?: string;
};

export type HotelDialogProps = {
  onClose: () => void;
  onAdd: (data: HotelData) => void;
  initialData?: HotelData;
  defaultDate?: string;
  trip?: Pick<TripData, "destination" | "country" | "segments">; // For suggesting nearby hotels and dates
  hotels?: StoredHotel[];
};

export type PackingDialogProps = {
  onClose: () => void;
  onAdd: (data: PackingData) => void;
};

export type ShoppingDialogProps = {
  onClose: () => void;
  onAdd: (data: ShoppingData) => void;
  shoppingPlaces: StoredPlace[];
  existingCategories: string[];
};

export type ActivityDialogProps = {
  onClose: () => void;
  onAdd: (data: ActivityData) => void;
  initialData?: ActivityData; 
};

export type TripDialogProps = {
  initialData?: TripData; // If present, we are editing
  onClose: () => void;
  onSubmit: (data: TripFormData) => Promise<void>;
};

export type ConfirmToItineraryDialogProps = {
  onClose: () => void;
  onConfirm: (date: string, time: string) => void;
  title: string;
  defaultDate?: string;
};

export type IconType = 
  | "activity" | "visit" | "eat" | "hotel" | "transport" 
  | "landmark" | "day-trip" | "shopping" | "experience" 
  | "nature" | "entertainment" | "culture" | "nightlife"
  | "flight"; // <-- ADD THIS

export type ItineraryItem = {
  id: number;
  time: string;
  activity: string;
  location: string;
  notes?: string;
  iconType: IconType;
  createdByUid?: string | null;
  createdAt?: string;
  sourceId?: string; 
  googleMapsUrl?: string;
  leg?: "departure" | "arrival"; // Which end of a flight or transport booking this is
  transitStart?: string; 
  transitEnd?: string;
};

export type ItineraryDay = {
  day: number;
  date: string;
  items: ItineraryItem[];
};

export type HomePageProps = {
  trips: TripData[];
  loading: boolean;
  onSelectTrip: (trip: TripData) => void;
  onCreateTrip: (trip: TripFormData) => Promise<TripData>;
  onUpdateTrip: (tripId: number, data: TripFormData) => Promise<void>;
  onDeleteTrip: (tripId: number) => void;
  onRespondInvite: (trip: TripData, accept: boolean) => void; 
  onOpenFriends: () => void;
};

export type TripCardProps = {
  trip: TripData;
  onClick: () => void;
  onDelete: () => void;
  onEdit: () => void;
  isInvited: boolean;
  onAccept?: () => void;
  onDecline?: () => void;
};

export type TripViewProps = {
  trip: TripData;
  onBack: (trip: TripData) => void; // Passes on the latest version
};

export type TabId =
  | "itinerary"
  | "places"
  | "shopping"
  | "photos"
  | "scrapbook"
  | "admin"
  | "budget";

export type TransportDialogProps = {
  initialData?: TransportData;
  onClose: () => void;
  onAdd: (data: TransportData) => void;
  defaultDate?: string; 
};
