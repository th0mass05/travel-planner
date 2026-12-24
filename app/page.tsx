"use client";
import { useRouter } from "next/navigation";
import TripGlobe from "./components/shared/TripGlobe";
import Reveal from "./components/shared/Reveal";
import AccountMenu from "./components/shared/AccountMenu";
import { findTripPlace, googleGeocode, needsPlace, placeKey } from "./helpers/globe";
import { askToConfirm, notify } from "./components/shared/Notices";
import ProfileView from "./components/ProfileView"; 
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";   
import { signOut } from "firebase/auth";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";   
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import useUserName from "./hooks/useUserName";
import CreatorBadge from "./hooks/CreatorBadge";
import { formatDistanceToNow } from "date-fns";
import emailjs from "@emailjs/browser";
import React, { useState, useEffect, useRef, useCallback, useMemo, useLayoutEffect } from "react";
import TabIndicator from "./components/shared/TabIndicator";
import MotionList from "./components/shared/MotionList";
import Autocomplete from "react-google-autocomplete";
import { GoogleMap, Marker, InfoWindow, useJsApiLoader } from '@react-google-maps/api';
import TripAuthorInfo from "./helpers/TripAuthorInfo";
import LinkedItemDetails from "./components/shared/LinkedItemDetails";
import FriendsView from "./components/FriendsView";
import TripHeader from "./components/shared/TripHeader";
import HeaderPhotoDialog from "./components/dialogs/HeaderPhotoDialog";
import { requestPlacePhotos } from "./components/shared/PhotoSuggestions";
import { storeTripImage } from "./helpers/tripImages";
import { FlightCard, HotelCard, TransportCard, PlaceCard, TripCard } from "./components/cards";
import {AdminTab, ItineraryTab, PlacesTab, PhotosTab, ScrapbookTab, ShoppingTab, BudgetTab} from "./components/tabs";
import {
  ActivityDialog, ConfirmToItineraryDialog, CostDialog, FlightDialog, HotelDialog, LocationManagerDialog, PackingDialog, PlaceDialog, PhotoDialog, ShoppingDialog, TransportDialog, TripDialog, ExpenseDialog, PlaceShoppingListDialog, SimpleCostDialog, DocumentDialog
} from "./components/dialogs" ; // Adjust this path if your dialogs are in a different folder
import { 
  TransportData, DocumentData, StoredTransport, PlaceType, PlaceData, 
  PhotoData, FlightData, HotelData, PackingData, ShoppingData, 
  ActivityData, View, TripStatus, TripFormData, TripSegment, TripData, 
  StoredFlight, StoredHotel, StoredPacking, ScrapbookEntry, 
  ScrapbookTabProps, StoredPlace, PlacesTabProps, PhotosTabProps, 
  DocumentDialogProps, PlaceFormData, PlaceDialogProps, PhotoDialogProps, 
  FlightDialogProps, HotelDialogProps, PackingDialogProps, 
  ShoppingDialogProps, ActivityDialogProps, TripDialogProps, 
  ConfirmToItineraryDialogProps, IconType, ItineraryItem, ItineraryDay, 
  HomePageProps, TripCardProps, TripViewProps, TabId, TripHeaderChange 
} from "./types"; 
import { 
  createGoogleCalendarLink,
  deleteKey,
  getDatesInRange,
  compressImage,
  removeFromItineraryBySource,
  updateItineraryBySource,
  getAvailableLocations,
  mapLibraries
} from "./helpers/helpers";
import { formatDay, tripStatus, tripYear } from "./helpers/tripDates";
import {
  iconMap,
  categoryIcons,
  CATEGORY_COLORS,
  PLACE_CATEGORIES
} from "./styling/styling"; 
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
  WalletIcon,
  WineIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { storage } from "../firebaseStore";
import { exp } from "firebase/firestore/pipelines";
import { actionAsyncStorage } from "next/dist/server/app-render/action-async-storage.external";




// Uploads newly chosen photos, and leaves ones that have not changed alone
async function storeTripPhotos(tripId: number, data: TripFormData, existing?: TripData) {
  const store = (image = "", before = "") => image === before ? image : storeTripImage(tripId, image);
  const [imageUrl, headerImageUrl] = await Promise.all([store(data.imageUrl, existing?.imageUrl), store(data.headerImageUrl, existing?.headerImageUrl)]);
  return { imageUrl, headerImageUrl };
}

export default function TravelJournal() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [currentView, setCurrentView] = useState("home");
  const [selectedTrip, setSelectedTrip] = useState<TripData | null>(null);
  const [trips, setTrips] = useState<TripData[]>([]);
  const [account, setAccount] = useState({ email: "", photoUrl: "" });
  const [profileTab, setProfileTab] = useState<"favorites" | "account">("favorites");
  const [toastMsg, setToastMsg] = useState("");
  
  const [loading, setLoading] = useState(true);
  const handleLogout = async () => {
    await signOut(auth);
  };

  // --- THE GLOBE: where each trip is, and the journey into and out of a trip ---
  const { isLoaded: mapsReady } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    libraries: mapLibraries,
  });
  // Each trip is looked up once, then saved, and again only if its first stop, name or country changes
  const lookedUp = useRef(new Set<string>());
  useEffect(() => {
    if (!mapsReady) return;
    for (const trip of trips.filter(needsPlace)) {
      const query = placeKey(trip);
      if (lookedUp.current.has(`${trip.id}:${query}`)) continue;
      lookedUp.current.add(`${trip.id}:${query}`);
      findTripPlace(trip, googleGeocode).then(async point => {
        if (!point) return;
        const globe = { ...point, query };
        setTrips(previous => previous.map(entry => entry.id === trip.id ? { ...entry, globe } : entry));
        await storage.updateMany([{ key: `trip:${trip.id}`, value: { globe } }]);
      }).catch(issue => console.warn("Could not save where this trip is on the globe", issue));
    }
  }, [mapsReady, trips]);

  // leaving: the page fades and the globe turns to the trip. opening: the trip grows out of its pin.
  // closing: the trip shrinks back into its pin, then the journeys return.
  const [journey, setJourney] = useState<{ trip: TripData; phase: "leaving" | "opening" | "closing" } | null>(null);
  const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const openTrip = (trip: TripData) => {
    if (journey) return;
    if (!trip.globe || lessMotion()) {
      window.scrollTo(0, 0);
      setSelectedTrip(trip);
      setCurrentView("trip");
      return;
    }
    setJourney({ trip, phase: "leaving" });
  };
  const arrive = () => {
    if (journey?.phase !== "leaving") return;
    window.scrollTo(0, 0);
    setSelectedTrip(journey.trip);
    setCurrentView("trip");
    setJourney({ ...journey, phase: "opening" });
  };
  const closeTrip = (latest: TripData) => {
    setTrips(previous => previous.map(trip => trip.id === latest.id ? latest : trip));
    if (!latest.globe || lessMotion() || journey) {
      setJourney(null);
      setCurrentView("home");
      setSelectedTrip(null);
      return;
    }
    setJourney({ trip: latest, phase: "closing" });
  };
  const finishJourney = () => {
    if (journey?.phase === "closing") {
      setCurrentView("home");
      setSelectedTrip(null);
    }
    setJourney(null);
  };

  // SINGLE AUTH LISTENER (this handles redirect + loading trips)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.push("/login");
        return;
      }

      // user exists → load their trips
      loadTrips(user.uid);
    });

    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) return;

      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) {
          setDisplayName(snap.data().name || "");
          setAccount({ email: user.email || "", photoUrl: snap.data().photoUrl || "" });
        } else {
          setAccount({ email: user.email || "", photoUrl: "" });
        }
      } catch (e) {
        console.error("Failed to load display name", e);
      }
    });

    return unsub;
  }, []);

  const updateTrip = async (tripId: number, data: TripFormData) => {
    const user = auth.currentUser;
    if (!user) return;

    // 1. Get the existing trip so we don't lose members/id/created info
    const existing = trips.find(t => t.id === tripId);
    if (!existing) return;

    // 2. Save only what the form holds, so members, locations and anything else changed since are kept
    const photos = await storeTripPhotos(tripId, data, existing);
    await storage.updateMany([{ key: `trip:${tripId}`, value: { ...data, ...photos } }]);

    // 3. Refresh the UI list
    await loadTrips(user.uid);
  };
  const loadTrips = async (uid: string) => {
    setLoading(true);
    const userEmail = auth.currentUser?.email;

    try {
      
      
      const allTrips = await storage.getAll<TripData>("trip:");
      
      const loadedTrips: TripData[] = [];

      // Process in memory (Instant)
      allTrips.forEach((trip) => {
         // Ensure trip data is valid
         if (!trip || !trip.id) return;

         // 1. Is user a full member?
         const isMember = trip.ownerId === uid || trip.members?.includes(uid);
         
         // 2. Is user invited?
         const isInvited = userEmail && trip.invites?.includes(userEmail);

         if (isMember) {
           loadedTrips.push(trip);
         } else if (isInvited) {
           // Add to list with pending flag
           loadedTrips.push({ ...trip, isPendingInvite: true });
         }
      });

      setTrips(loadedTrips.sort((a, b) => b.id - a.id));

    } catch (error) {
      console.error("Error loading trips:", error);
    }

    setLoading(false);
  };


  const handleRespondToInvite = async (trip: TripData, accept: boolean) => {
    const user = auth.currentUser;
    if (!user || !user.email) return;

    try {
      // 1. Fetch fresh trip data
      const tripSnap = await storage.get(`trip:${trip.id}`);
      if (!tripSnap?.value) return;
      const currentTrip = JSON.parse(tripSnap.value);

      // 2. Remove email from 'invites'
      const newInvites = (currentTrip.invites || []).filter((e: string) => e !== user.email);
      
      let updatedTrip = { ...currentTrip, invites: newInvites };

      // 3. If accepted, add UID to 'members'
      if (accept) {
        const newMembers = [...(currentTrip.members || []), user.uid];
        updatedTrip = { ...updatedTrip, members: newMembers };
      }

      // 4. Save
      await storage.set(`trip:${trip.id}`, updatedTrip);

      // 5. Reload UI
      await loadTrips(user.uid);
      
    } catch (err) {
      console.error("Failed to respond to invite", err);
    }
  };
  const createTrip = async (tripData: TripFormData): Promise<TripData> => {
    const user = auth.currentUser;
    if (!user) throw new Error("Not logged in");

    // Photos are uploaded once the trip exists, as they belong to it
    const trip: TripData = {
      id: Date.now(),
      ...tripData,
      imageUrl: "",
      headerImageUrl: "",
      ownerId: user.uid,
      members: [user.uid],
      createdAt: new Date().toISOString(),
      createdByUid: user.uid,
    };

    await storage.set(`trip:${trip.id}`, trip);
    try {
      const photos = await storeTripPhotos(trip.id, tripData);
      await storage.updateMany([{ key: `trip:${trip.id}`, value: photos }]);
      Object.assign(trip, photos);
    } catch (issue) {
      console.error("The trip was created, but its photo could not be saved", issue);
      notify("Your journey was created, but its photo couldn't be saved. You can add it again from Edit.", "problem");
    }



    setSelectedTrip(trip);
    setCurrentView("trip");
    loadTrips(user.uid);

    return trip;
  };

  const deleteTrip = async (tripId: number) => {
    const user = auth.currentUser;
    if (!user) return;

    const confirmed = await askToConfirm({ title: "Delete this trip?", message: "This can't be undone.", confirmLabel: "Delete trip" });
    if (!confirmed) return;

    try {
      await deleteKey(`trip:${tripId}`);

      // If user was viewing it, go home
      if (selectedTrip?.id === tripId) {
        setSelectedTrip(null);
        setCurrentView("home");
      }

      // reload trips list
      await loadTrips(user.uid);

    } catch (err) {
      console.error("Delete trip failed:", err);
      notify("The trip couldn't be deleted. Please try again.", "problem");
    }
  };



  // Profile and Friends open at their top, in the same frame they fade in
  useLayoutEffect(() => {
    if (currentView === "profile" || currentView === "friends") window.scrollTo({ top: 0, behavior: "instant" });
  }, [currentView]);

  let view: React.ReactNode = null;
  if (currentView === "home") {
    view = (
      <div className={`relative z-[1] [&_button]:cursor-pointer ${journey?.phase === "leaving" ? "pointer-events-none opacity-0 transition-opacity duration-200" : "page-in"}`}>
        
      {/* The account menu, top left */}
      <div className="mx-auto w-full max-w-7xl p-4">
        <AccountMenu
          name={displayName} email={account.email} photoUrl={account.photoUrl}
          onFriends={() => setCurrentView("friends")}
          onProfile={() => { setProfileTab("favorites"); setCurrentView("profile"); }}
          onSettings={() => { setProfileTab("account"); setCurrentView("profile"); }}
          onLogout={handleLogout}
        />
      </div>

      <HomePage
        trips={trips}
        loading={loading}
        onSelectTrip={openTrip}
        onCreateTrip={createTrip}
        onUpdateTrip={updateTrip}
        onDeleteTrip={deleteTrip}
        onRespondInvite={handleRespondToInvite}
        onOpenFriends={() => setCurrentView("friends")}
      />


      </div>
    );
  } else if (currentView === "trip" && selectedTrip) {
    view = (
      <Reveal phase={journey?.phase} onDone={finishJourney}>
        <TripView trip={selectedTrip} onBack={closeTrip} />
      </Reveal>
    );
  } else if (currentView === "profile") {
    view = <div className="page-in"><ProfileView startTab={profileTab} onBack={() => setCurrentView("home")} /></div>;
  } else if (currentView === "friends") {
    view = <div className="page-in"><FriendsView onBack={() => setCurrentView("home")} /></div>;
  }

  const focus = journey?.trip.globe ? { id: journey.trip.id, ...journey.trip.globe } : null;
  return (
    <>
      {(currentView === "home" || journey) && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#FDFCF8]">
          <div className={`globe-stage ${journey ? "is-focused" : ""}`}>
            <TripGlobe
              markers={trips.flatMap(trip => trip.globe && !trip.isPendingInvite ? [{ id: trip.id, status: tripStatus(trip), ...trip.globe }] : [])}
              focus={focus} instant={journey?.phase === "closing"} onArrived={arrive}
            />
          </div>
        </div>
      )}
      {view}
    </>
  );
}

function HomePage({
  trips,
  loading,
  onSelectTrip,
  onCreateTrip,
  onUpdateTrip,
  onDeleteTrip,
  onRespondInvite,
  onOpenFriends
}: HomePageProps) {
  
  const [filter, setFilter] = useState("all"); 
  const [showTripDialog, setShowTripDialog] = useState(false);
  const [editingTrip, setEditingTrip] = useState<TripData | null>(null);
  const handleSaveTrip = async (data: TripFormData) => {
    if (editingTrip) {
      
      await onUpdateTrip(editingTrip.id, data);
    } else {
      // Create new trip
      await onCreateTrip(data);
    }
    setShowTripDialog(false);
    setEditingTrip(null);
  };

  const openCreate = () => {
    setEditingTrip(null);
    setShowTripDialog(true);
  };

  const openEdit = (trip: TripData) => {
    setEditingTrip(trip);
    setShowTripDialog(true);
  };
  // Filter logic remains the same...
  const filteredTrips = trips.filter((trip) => {
    if (filter === "invited") return trip.isPendingInvite;
    if (trip.isPendingInvite) return false;
    if (filter === "all") return true;
    return tripStatus(trip) === filter;
  });

  const inviteCount = trips.filter(t => t.isPendingInvite).length;

  

  return (
    <div className="min-h-screen font-sans selection:bg-rose-100 flex flex-col">
      {/* 1. Load Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;500;700&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400&display=swap');
        
        .font-serif { font-family: 'Playfair Display', serif; }
        .font-sans { font-family: 'DM Sans', sans-serif; }
      `}</style>

      {/* 2. Hero Section - COMPACT VERSION */}
      <div className="relative pt-10 pb-8 px-8 overflow-hidden shrink-0">
        {/* Decorative background element */}
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-rose-400 via-orange-300 to-amber-200" />
        
        <div className="max-w-7xl mx-auto flex justify-between items-start mb-6 relative z-20">
        {/* Top Left: Friends Button */}
          
        </div>
        <div className="max-w-4xl mx-auto text-center relative z-10">
             {/* BIGGER BADGE */}
             <div className="inline-block mb-4 px-6 py-2 rounded-full bg-stone-100 text-stone-700 text-sm font-bold tracking-widest uppercase shadow-sm border border-stone-200">
               Your Travel Journal
             </div>
             
             {/* SMALLER HEADLINE */}
             <h1 className="text-5xl md:text-6xl font-serif text-stone-900 mb-4 tracking-tight leading-tight">
               Collect Moments.
             </h1>
             
             <p className="text-stone-500 text-lg font-light mb-6 max-w-xl mx-auto leading-relaxed">
               Your personal archive of adventures and memories.
             </p>
             
             <button
              onClick={openCreate}
              className="group relative inline-flex items-center gap-2 px-6 py-3 bg-stone-900 text-white rounded-full hover:bg-stone-800 transition shadow-lg hover:shadow-xl hover:-translate-y-0.5 text-sm font-medium tracking-wide"
            >
              <PlusIcon weight="bold" size={18} className="text-rose-200" /> 
              <span>Start New Journey</span>
            </button>
        </div>
      </div>

      {/* 3. Main Content Area - REDUCED WHITESPACE */}
      <div className="max-w-7xl mx-auto px-6 py-8 w-full flex-1">
        
        {/* Filter Tabs - REDUCED MARGIN */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-stone-100 pb-3">
          <div>
            <h2 className="text-2xl font-serif text-stone-900">Your Journeys</h2>
            <p className="text-stone-500 text-sm font-light">
              {trips.filter(t => !t.isPendingInvite).length} adventures recorded
            </p>
          </div>
          
          <div className="flex gap-1 p-1 bg-stone-100 rounded-lg self-start md:self-auto">
            {["all", "upcoming", "ongoing", "completed"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide transition ${
                  filter === f
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-400 hover:text-stone-700 hover:bg-stone-200/50"
                }`}
              >
                {f}
              </button>
            ))}

            <button
               onClick={() => setFilter("invited")}
               className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide transition flex items-center gap-2 ${
                 filter === "invited"
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-400 hover:text-stone-700 hover:bg-stone-200/50"
               }`}
             >
               Invites
               {inviteCount > 0 && (
                 <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">
                   {inviteCount}
                 </span>
               )}
            </button>
          </div>
        </div>

        {/* Grid Area - TIGHTER GRID */}
        {loading ? (
          <div className="flex justify-center py-10">
            <div className="animate-pulse flex flex-col items-center">
              <div className="w-10 h-10 bg-stone-200 rounded-full mb-3"></div>
              <div className="h-3 w-24 bg-stone-200 rounded"></div>
            </div>
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-stone-200">
            <div className="w-12 h-12 bg-stone-50 rounded-full flex items-center justify-center mx-auto mb-3 text-stone-300">
              <MapPinIcon size={24} />
            </div>
            <p className="text-stone-900 font-serif text-lg mb-1">No journeys found</p>
            <p className="text-stone-500 text-sm">Time to plan your next adventure.</p>
          </div>
        ) : (
          // Changing the filter: trips that stay slide to their new spots, others fade out or in, so you can see which stayed
          <MotionList watch={filteredTrips.map(trip => trip.id).join()} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-8">
            {filteredTrips.map((trip) => (
              <div key={trip.id} data-motion-key={trip.id}>
              <TripCard
                trip={trip}
                onClick={() => !trip.isPendingInvite && onSelectTrip(trip)}
                onDelete={() => onDeleteTrip(trip.id)}
                isInvited={trip.isPendingInvite || false}
                onEdit={() => openEdit(trip)}
                onAccept={() => onRespondInvite(trip, true)}
                onDecline={() => onRespondInvite(trip, false)}
              />
              </div>
            ))}
          </MotionList>
        )}
      </div>

      {showTripDialog && (
        <TripDialog
          initialData={editingTrip || undefined}
          onClose={() => {
            setShowTripDialog(false);
            setEditingTrip(null);
          }}
          onSubmit={handleSaveTrip}
        />
      )}
    </div>
  );
}

function TripView({ trip: initialTrip, onBack }: TripViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>("itinerary");
  const [trip, setTrip] = useState<TripData>(initialTrip);
  const tabsRef = useRef<HTMLDivElement>(null);

  const tabsAnchorRef = useRef<HTMLDivElement>(null);

  // Switching tabs while scrolled down the page: go straight back to the top of the tabs, in the same frame as
  // the new tab appears, so the page never shows the old scroll position against the new content
  useLayoutEffect(() => {
    const anchor = tabsAnchorRef.current;
    if (!anchor) return;
    const tabsPosition = anchor.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > tabsPosition) window.scrollTo({ top: tabsPosition, behavior: "instant" });
  }, [activeTab]);
  
  useEffect(() => {
    const unsub = onSnapshot(doc(db, "travelData", `trip:${initialTrip.id}`), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        const realData = data.value ? JSON.parse(data.value) : data;
        setTrip((prev) => ({ ...prev, ...realData }));
      }
    });
    return () => unsub();
  }, [initialTrip.id]);

  const [editingHeader, setEditingHeader] = useState(false);
  const [headerPlaces, setHeaderPlaces] = useState<StoredPlace[] | null>(null);
  const openHeaderEditor = () => {
    setEditingHeader(true);
    storage.getAll<StoredPlace>(`place:${trip.id}:`).then(setHeaderPlaces, issue => {
      console.error("Could not load places for header ideas", issue);
      setHeaderPlaces([]);
    });
  };
  const saveHeader = async (change: TripHeaderChange, downloadLocation?: string) => {
    const saved = { ...change, headerImageUrl: await storeTripImage(trip.id, change.headerImageUrl) };
    await storage.updateMany([{ key: `trip:${trip.id}`, value: saved }]);
    setTrip(previous => ({ ...previous, ...saved }));
    // Unsplash asks to be told when one of its photos is used
    if (downloadLocation) requestPlacePhotos({ tripId: trip.id, used: downloadLocation }).catch(() => {});
  };

  const [summary, setSummary] = useState({
    flights: 0,
    hotels: 0,
    activities: 0,
    places: 0,
    photos: 0,
    locations: 0
  });

  
  const loadSummary = async () => {
    
    // For brevity in this snippet, I am assuming you kept the logic from the previous file.
     const getAll = async (prefix: string) => {
      const res = await storage.list(prefix);
      if (!res?.keys) return [];
      const promises = res.keys.map((key) => storage.get(key));
      const results = await Promise.all(promises);
      return results.map((r) => (r?.value ? JSON.parse(r.value) : null)).filter((i) => i !== null);
    };

    try {
      const allFlights = await getAll(`flight:${trip.id}:`);
      const flightCount = allFlights.filter((f: any) => f.status === "confirmed").length;
      const allHotels = await getAll(`hotel:${trip.id}:`);
      const hotelCount = allHotels.filter((h: any) => h.status === "confirmed").length;
      const eats = await getAll(`place:${trip.id}:eat:`);
      const visits = await getAll(`place:${trip.id}:visit:`);
      const placeCount = [...eats, ...visits].filter((p: any) => p.confirmed === true).length;
      const photoRes = await storage.list(`photo:${trip.id}:`);
      const photoCount = photoRes?.keys?.length || 0;
      const itineraryRes = await storage.list(`itinerary:${trip.id}:date:`);
      let activityCount = 0;
      if (itineraryRes?.keys) {
        for (const key of itineraryRes.keys) {
          const data = await storage.get(key);
          if (data?.value) {
            const parsed = JSON.parse(data.value);
            activityCount += parsed.items?.length || 0;
          }
        }
      }
      const uniqueLocations = new Set(trip.segments?.map((s) => s.location.trim()) || []).size;
      setSummary({ flights: flightCount, hotels: hotelCount, activities: activityCount, places: placeCount, photos: photoCount, locations: uniqueLocations });
    } catch (e) { console.error(e); }
  };

  useEffect(() => { loadSummary(); }, [trip.id, trip.segments]);

  const dayCount = Math.ceil((new Date(trip.endDate).getTime() - new Date(trip.startDate).getTime()) / (1000 * 60 * 60 * 24)) + 1;


  const tabs: { id: TabId; label: string; icon: any }[] = [
    { id: "itinerary", label: "Itinerary", icon: CalendarIcon },
    { id: "places", label: "Places", icon: MapPinIcon }, 
    { id: "shopping", label: "Wishlist", icon: ShoppingBagIcon },
    { id: "photos", label: "Gallery", icon: CameraIcon },
    { id: "scrapbook", label: "Journal", icon: SparkleIcon },
    { id: "admin", label: "Admin", icon: PackageIcon },
    { id: "budget", label: "Budget", icon: WalletIcon },
  ];

  return (
    <div className="min-h-screen bg-[#FDFCF8] font-sans text-stone-900 selection:bg-rose-100 [&_button]:cursor-pointer">
       {/* Font Style Block (Repeated here to ensure it loads if user lands directly) */}
       <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;500;700&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400&display=swap');
        .font-serif { font-family: 'Playfair Display', serif; }
        .font-sans { font-family: 'DM Sans', sans-serif; }
      `}</style>

      {/* 1. HERO HEADER */}
      <TripHeader trip={trip} onBack={() => onBack(trip)} onEdit={openHeaderEditor} />
      {editingHeader && <HeaderPhotoDialog trip={trip} places={headerPlaces} onSave={saveHeader} onClose={() => setEditingHeader(false)} />}

      {/* 2. STATS BAR */}
      <div ref={tabsAnchorRef} className="h-0 w-full" style={{ scrollMarginTop: '20px' }} />

      {/* 2. STATS BAR & TABS CONTAINER (Notice we removed the ref from here!) */}
      <div className="border-b border-stone-200 bg-white sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            
            {/* Stats */}
            <div className="flex items-center gap-6 text-sm text-stone-500 font-medium overflow-x-auto no-scrollbar">
                <span className="text-stone-900">{dayCount} Days</span>
                <span className="h-4 w-px bg-stone-200" />
                <span>{summary.locations} Locations</span>
                <span>{summary.flights} Flights</span>
                <span>{summary.activities} Activities</span>
                <span>{summary.places} Places</span>
            </div>

            {/* Dates */}
            <div className="text-stone-400 text-sm font-medium whitespace-nowrap">
                {formatDay(trip.startDate, { month: 'long', day: 'numeric' })} 
                {' — '} 
                {formatDay(trip.endDate, { month: 'long', day: 'numeric' })}
            </div>
        </div>

        {/* 3. TABS NAVIGATION */}
        <div className="max-w-7xl mx-auto px-6 overflow-x-auto no-scrollbar">
            <div className="relative flex gap-8">
                {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                    <button
                    key={tab.id}
                    data-tab={tab.id}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`group flex items-center gap-2 py-4 border-b-2 transition-colors duration-150 whitespace-nowrap ${
                        isActive
                        ? "border-transparent text-stone-900"
                        : "border-transparent text-stone-400 hover:text-stone-600 hover:border-stone-200"
                    }`}
                    >
                    <Icon size={16} className={isActive ? "text-rose-500" : "group-hover:text-stone-500"} />
                    <span className={`text-sm ${isActive ? "font-bold tracking-wide" : "font-medium"}`}>
                        {tab.label}
                    </span>
                    </button>
                );
                })}
                <TabIndicator active={activeTab} />
            </div>
        </div>
      </div>

      {/* 4. CONTENT AREA: each tab fades in when chosen */}
      <div key={activeTab} className="tab-content-in max-w-7xl w-full mx-auto px-6 py-12 min-h-screen">
        {activeTab === "itinerary" && <ItineraryTab trip={trip} />}
        {activeTab === "places" && <PlacesTab tripId={trip.id} country={trip.country} />}
        {activeTab === "shopping" && <ShoppingTab tripId={trip.id} />}
        {activeTab === "photos" && <PhotosTab tripId={trip.id} />}
        {activeTab === "scrapbook" && <ScrapbookTab trip={trip} />}
        {activeTab === "admin" && <AdminTab tripId={trip.id} />}
        {activeTab === "budget" && <BudgetTab tripId={trip.id} />}
      </div>
    </div>
  );
}
