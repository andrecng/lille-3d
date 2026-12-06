import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { LilleAddressSuggestion, LilleRoute } from "@/lib/types";

const LILLE_BOUNDS = {
  minLat: 50.55,
  maxLat: 50.73,
  minLng: 2.92,
  maxLng: 3.24,
};

const FALLBACK_LILLE_LANDMARKS: LilleAddressSuggestion[] = [
  {
    id: "fallback-grand-place",
    label: "Place du Général de Gaulle (Grand'Place), Lille",
    street: "Place du Général de Gaulle",
    context: "59800 · Lille Centre",
    lat: 50.6369,
    lng: 3.0635,
  },
  {
    id: "fallback-gare-flandes",
    label: "Gare de Lille-Flandres, Place des Buisses, Lille",
    street: "Place des Buisses",
    context: "59800 · Lille Centre",
    lat: 50.6365,
    lng: 3.0706,
  },
  {
    id: "fallback-citadelle",
    label: "Parc de la Citadelle, Avenue du 43e Régiment d'Infanterie, Lille",
    street: "Avenue du 43e Régiment d'Infanterie",
    context: "59800 · Vauban-Esquermes",
    lat: 50.6413,
    lng: 3.0445,
  },
  {
    id: "fallback-euratechnologies",
    label: "EuraTechnologies, Place de Saintignon, Lille",
    street: "Place de Saintignon",
    context: "59000 · Bois-Blancs",
    lat: 50.6333,
    lng: 3.0205,
  },
  {
    id: "fallback-rue-bethune",
    label: "Rue de Béthune, Lille",
    street: "Rue de Béthune",
    context: "59800 · Lille Centre",
    lat: 50.6338,
    lng: 3.0642,
  },
  {
    id: "fallback-palais-beaux-arts",
    label: "Palais des Beaux-Arts, Place de la République, Lille",
    street: "Place de la République",
    context: "59800 · Lille Centre",
    lat: 50.6308,
    lng: 3.0626,
  },
  {
    id: "fallback-fives",
    label: "Fives Cail, Rue de Pévèle, Lille",
    street: "Rue de Pévèle",
    context: "59800 · Fives",
    lat: 50.6327,
    lng: 3.0894,
  },
  {
    id: "fallback-wazemmes",
    label: "Marché de Wazemmes, Place de la Nouvelle Aventure, Lille",
    street: "Place de la Nouvelle Aventure",
    context: "59000 · Wazemmes",
    lat: 50.6256,
    lng: 3.0518,
  },
  {
    id: "fallback-vieux-lille",
    label: "Cathédrale Notre-Dame de la Treille, Place Gilleson, Vieux-Lille",
    street: "Place Gilleson",
    context: "59800 · Vieux-Lille",
    lat: 50.6401,
    lng: 3.0623,
  },
  {
    id: "fallback-bois-blancs-deule",
    label: "Quais de la Deûle, Pont de la Citadelle, Lille",
    street: "Quai de l'Ouest",
    context: "59000 · Bois-Blancs / Deûle",
    lat: 50.6376,
    lng: 3.0384,
  },
];

const routeQuerySchema = z.object({
  fromLat: z.coerce.number().min(LILLE_BOUNDS.minLat).max(LILLE_BOUNDS.maxLat),
  fromLng: z.coerce.number().min(LILLE_BOUNDS.minLng).max(LILLE_BOUNDS.maxLng),
  toLat: z.coerce.number().min(LILLE_BOUNDS.minLat).max(LILLE_BOUNDS.maxLat),
  toLng: z.coerce.number().min(LILLE_BOUNDS.minLng).max(LILLE_BOUNDS.maxLng),
  travel: z.enum(["foot", "bike"]).default("foot"),
  originLabel: z.string().trim().max(120).optional(),
  destinationLabel: z.string().trim().max(160).optional(),
});

function inLilleMelBounds(lat: number, lng: number): boolean {
  return (
    lat >= LILLE_BOUNDS.minLat &&
    lat <= LILLE_BOUNDS.maxLat &&
    lng >= LILLE_BOUNDS.minLng &&
    lng <= LILLE_BOUNDS.maxLng
  );
}

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function computeRealisticDurationMinutes(
  distanceMeters: number,
  travelMode: "foot" | "bike"
): number {
  const metersPerMinute = travelMode === "bike" ? 235 : 78;
  return Math.max(1, Math.round(distanceMeters / metersPerMinute));
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "search";

  if (mode === "search") {
    const rawQuery = (searchParams.get("q") ?? "").trim();
    if (rawQuery.length < 2) {
      return NextResponse.json({
        suggestions: FALLBACK_LILLE_LANDMARKS.slice(0, 5),
      });
    }

    const qNorm = normalizeText(rawQuery);
    const qTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
    const localMatches = FALLBACK_LILLE_LANDMARKS.filter((item) => {
      const hay = normalizeText(`${item.label} ${item.street} ${item.context}`);
      if (hay.includes(qNorm)) return true;
      return qTokens.length > 0 && qTokens.every((tok) => hay.includes(tok));
    });

    const banSuggestions: LilleAddressSuggestion[] = [];
    try {
      const banUrl = new URL("https://api-adresse.data.gouv.fr/search/");
      banUrl.searchParams.set("q", `${rawQuery} Lille`);
      banUrl.searchParams.set("limit", "8");
      banUrl.searchParams.set("lat", "50.6365");
      banUrl.searchParams.set("lon", "3.0635");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const response = await fetch(banUrl.toString(), {
        signal: controller.signal,
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const payload = (await response.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: {
              id?: string;
              label?: string;
              name?: string;
              postcode?: string;
              city?: string;
              context?: string;
            };
          }>;
        };

        for (const feature of payload.features ?? []) {
          const coords = feature.geometry?.coordinates;
          const props = feature.properties;
          if (!coords || coords.length < 2 || !props?.label) continue;
          const [lng, lat] = coords;
          if (!inLilleMelBounds(lat, lng)) continue;

          banSuggestions.push({
            id: props.id ?? `ban-${lat.toFixed(5)}-${lng.toFixed(5)}`,
            label: props.label,
            street: props.name ?? props.label,
            context: [props.postcode, props.city].filter(Boolean).join(" · ") || "Lille · MEL",
            lat,
            lng,
          });
        }
      }
    } catch {
      // Fallback landmarks below handle offline / rate-limited geocoding cleanly.
    }

    const seen = new Set<string>();
    const combined: LilleAddressSuggestion[] = [];
    for (const item of [...localMatches, ...banSuggestions]) {
      const dedupeKey = `${item.lat.toFixed(4)}:${item.lng.toFixed(4)}:${normalizeText(item.street)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      combined.push(item);
      if (combined.length >= 6) break;
    }

    return NextResponse.json({ suggestions: combined });
  }

  if (mode === "route") {
    const parsed = routeQuerySchema.safeParse({
      fromLat: searchParams.get("fromLat"),
      fromLng: searchParams.get("fromLng"),
      toLat: searchParams.get("toLat"),
      toLng: searchParams.get("toLng"),
      travel: searchParams.get("travel") ?? "foot",
      originLabel: searchParams.get("originLabel") ?? undefined,
      destinationLabel: searchParams.get("destinationLabel") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Coordonnées d'itinéraire invalides (zone Lille requise)." },
        { status: 400 }
      );
    }

    const { fromLat, fromLng, toLat, toLng, travel, originLabel, destinationLabel } = parsed.data;
    const osrmProfile = travel === "bike" ? "cycling" : "foot";

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/${osrmProfile}/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const response = await fetch(osrmUrl, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = (await response.json()) as {
          code?: string;
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: {
              coordinates?: Array<[number, number]>;
            };
          }>;
        };

        const firstRoute = data.routes?.[0];
        const coords = firstRoute?.geometry?.coordinates;
        if (data.code === "Ok" && firstRoute && coords && coords.length >= 2) {
          const distanceMeters = Math.round(
            firstRoute.distance ?? haversineMeters(fromLat, fromLng, toLat, toLng)
          );
          const durationMinutes = computeRealisticDurationMinutes(distanceMeters, travel);

          const route: LilleRoute = {
            id: `route-${Date.now()}`,
            originLabel: originLabel || "Départ à Lille",
            originCoordinates: { lat: fromLat, lng: fromLng },
            destinationLabel: destinationLabel || "Destination à Lille",
            destinationCoordinates: { lat: toLat, lng: toLng },
            travelMode: travel,
            distanceMeters,
            durationMinutes,
            coordinates: coords,
            fallback: false,
          };

          return NextResponse.json({ route });
        }
      }
    } catch {
      // Fallback below provides an immediate straight-line path if OSRM is unreachable.
    }

    const distanceMeters = haversineMeters(fromLat, fromLng, toLat, toLng);
    const route: LilleRoute = {
      id: `route-fallback-${Date.now()}`,
      originLabel: originLabel || "Départ à Lille",
      originCoordinates: { lat: fromLat, lng: fromLng },
      destinationLabel: destinationLabel || "Destination à Lille",
      destinationCoordinates: { lat: toLat, lng: toLng },
      travelMode: travel,
      distanceMeters,
      durationMinutes: computeRealisticDurationMinutes(distanceMeters, travel),
      coordinates: [
        [fromLng, fromLat],
        [toLng, toLat],
      ],
      fallback: true,
    };

    return NextResponse.json({ route });
  }

  return NextResponse.json({ error: "Paramètre mode invalide." }, { status: 400 });
}
