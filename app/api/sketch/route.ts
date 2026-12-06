import { NextRequest, NextResponse } from "next/server";
import { DEMO_SKETCH_OBJECTS } from "@/data/quests";
import { getAIProvider } from "@/lib/ai-provider";
import { Sketch3DObjectSchema } from "@/lib/types";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB strict limit
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // Support both multipart/form-data (real photo upload) and JSON (demo preset selection)
    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        demoPreset?: "ponton" | "bassin";
        questId?: string;
      };
      const preset =
        body.demoPreset === "bassin"
          ? DEMO_SKETCH_OBJECTS[1]
          : DEMO_SKETCH_OBJECTS[0];
      return NextResponse.json({
        mode: "demo",
        data: {
          ...preset,
          id: `sketch-${Date.now()}`,
          questId: body.questId ?? preset.questId,
        },
      });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const questId = String(formData.get("questId") || "deule-baignable");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Aucun fichier image reçu." },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error:
            "Image trop lourde (maximum 4 Mo). Réduisez la taille avant d'envoyer.",
        },
        { status: 413 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          error:
            "Format non supporté. Utilisez une photo PNG, JPG ou WebP.",
        },
        { status: 400 }
      );
    }

    const provider = getAIProvider();

    // In DEMO MODE or without API key, return a rich pre-built 3D object matching the quest
    if (!provider) {
      const chosen =
        questId === "deule-baignable"
          ? DEMO_SKETCH_OBJECTS[1]
          : DEMO_SKETCH_OBJECTS[0];
      return NextResponse.json({
        mode: "demo",
        data: {
          ...chosen,
          id: `sketch-${Date.now()}`,
          questId,
        },
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");

    const systemPrompt = `Tu es un architecte 3D pour "Odyssée".
On t'envoie la photo d'un dessin papier ou d'une maquette fabriquée par des élèves.
Tu dois traduire cet objet en une composition 3D simple (entre 4 et 14 primitives) pour react-three-fiber.
Réponds UNIQUEMENT en JSON strict (sans markdown) avec ce schéma :
{
  "name": "Nom évocateur de l'objet (max 45 caractères)",
  "description": "Courte description (2 phrases max)",
  "primitives": [
    {
      "type": "box" | "sphere" | "cylinder" | "cone",
      "position": [x, y, z],
      "scale": [sx, sy, sz],
      "rotation": [rx, ry, rz],
      "color": "#hexcolor",
      "opacity": 1
    }
  ]
}
Garde les coordonnées centrées autour de [0, 0.5, 0] dans une boîte de 4x3x4 unités.`;

    const rawJson = await provider.generateJSON({
      system: systemPrompt,
      userText: `Analyse cette photo pour la quête "${questId}" et génère l'objet 3D en JSON strict.`,
      imageBase64: base64,
      imageMediaType: file.type as
        | "image/jpeg"
        | "image/png"
        | "image/webp"
        | "image/gif",
    });

    const parsed = Sketch3DObjectSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) {
      const fallback =
        questId === "deule-baignable"
          ? DEMO_SKETCH_OBJECTS[1]
          : DEMO_SKETCH_OBJECTS[0];
      return NextResponse.json({
        mode: "fallback_demo",
        data: { ...fallback, id: `sketch-${Date.now()}`, questId },
      });
    }

    return NextResponse.json({
      mode: "live",
      data: {
        ...parsed.data,
        id: `sketch-${Date.now()}`,
        questId,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Erreur lors de la transformation de la photo en objet 3D." },
      { status: 500 }
    );
  }
}
