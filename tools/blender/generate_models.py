"""
generate_models.py — Les Veilleurs du Nexus
===========================================

Génère des modèles low-poly ORIGINAUX pour quelques unités du jeu et les
exporte au format glTF binaire (.glb).

Ces fichiers .glb sont 100 % OPTIONNELS : le client dispose d'un rendu
procédural Three.js de secours et le jeu reste jouable sans eux.

Utilisation (Blender doit être installé) :

    blender --background --python tools/blender/generate_models.py

Les modèles sont écrits dans :

    client/public/assets/models/{unitId}.glb

Le script ne s'exécute QUE dans Blender. Lancé avec un Python normal, il
affiche un message clair et se termine proprement (aucune exception).
"""

from __future__ import annotations

import os
import sys

# --- Détection de Blender -----------------------------------------------------
try:
    import bpy  # type: ignore
    import mathutils  # type: ignore
    _IN_BLENDER = True
except Exception:  # pragma: no cover - dépend de l'environnement
    bpy = None
    mathutils = None
    _IN_BLENDER = False


# --- Chemins ------------------------------------------------------------------
# Ce script vit dans : <repo>/tools/blender/generate_models.py
try:
    SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
    REPO_ROOT = os.path.dirname(os.path.dirname(SCRIPT_DIR))
except NameError:  # __file__ indisponible dans certains contextes
    REPO_ROOT = os.getcwd()

OUTPUT_DIR = os.path.join(REPO_ROOT, "client", "public", "assets", "models")


def hex_to_rgba(hex_color, alpha=1.0):
    """Convertit '#rrggbb' en tuple linéaire RGBA (0..1) pour Blender."""
    hex_color = hex_color.lstrip("#")
    r = int(hex_color[0:2], 16) / 255.0
    g = int(hex_color[2:4], 16) / 255.0
    b = int(hex_color[4:6], 16) / 255.0
    # Approx. sRGB -> linéaire, correctif de rendu courant.
    def to_linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (to_linear(r), to_linear(g), to_linear(b), alpha)


def make_material(name, hex_color, metallic=0.4, roughness=0.55):
    """Crée un matériau Principled BSDF coloré."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_color)
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = metallic
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = roughness
    # Couleur d'affichage du viewport (utile en low-poly plat).
    mat.diffuse_color = hex_to_rgba(hex_color)
    return mat


def _add_primitive(primitive, location, scale, rotation, material):
    """Ajoute une primitive Blender et la renvoie."""
    if primitive == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    elif primitive == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=1.0, depth=1.0, location=location)
    elif primitive == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=1.0, depth=1.0, location=location)
    elif primitive == "icosphere":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=location)
    elif primitive == "torus":
        bpy.ops.mesh.primitive_torus_add(location=location, major_radius=1.0, minor_radius=0.25)
    else:  # repli sûr : un cube
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)

    obj = bpy.context.active_object
    obj.scale = scale
    if rotation is not None:
        obj.rotation_euler = rotation
    if material is not None:
        obj.data.materials.append(material)
    return obj


def _apply_low_poly(obj, bevel_width=0.04, decimate_ratio=None):
    """Applique un léger biseau et, si demandé, une décimation low-poly."""
    # Biseau : adoucit les arêtes sans alourdir le maillage.
    bevel = obj.modifiers.new(name="LowPolyBevel", type="BEVEL")
    bevel.width = bevel_width
    bevel.segments = 1
    bevel.limit_method = "ANGLE"

    if decimate_ratio is not None and decimate_ratio < 1.0:
        dec = obj.modifiers.new(name="LowPolyDecimate", type="DECIMATE")
        dec.ratio = decimate_ratio

    # Applique les modifications pour que l'export contienne le résultat final.
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except RuntimeError:
            # Si une modification échoue, on la retire proprement.
            obj.modifiers.remove(mod)


def create_character(name, color, parts, decimate_ratio=None):
    """
    Crée un personnage low-poly réutilisable.

    name           : identifiant du modèle (ex. 'gardien').
    color          : couleur hex dominante (ex. '#6f7d8c').
    parts          : liste de dictionnaires décrivant chaque volume, p.ex.
                     {"type": "cube", "loc": (0,0,1), "scale": (0.6,0.4,1.0)}
                     type ∈ {"cube","cone","cylinder","icosphere","torus"}
    decimate_ratio : optionnel, ratio de décimation (ex. 0.6).

    Renvoie la liste des objets créés (regroupés par parent logique).
    """
    material = make_material(f"{name}_mat", color)
    created = []
    for i, part in enumerate(parts):
        obj = _add_primitive(
            primitive=part.get("type", "cube"),
            location=part.get("loc", (0.0, 0.0, 0.0)),
            scale=part.get("scale", (1.0, 1.0, 1.0)),
            rotation=part.get("rot"),
            material=material,
        )
        obj.name = f"{name}_part{i:02d}"
        _apply_low_poly(obj, bevel_width=part.get("bevel", 0.04), decimate_ratio=decimate_ratio)
        created.append(obj)
    print(f"[nexus] Modèle '{name}' créé ({len(created)} volumes).")
    return created


def reset_scene():
    """Vide entièrement la scène par défaut."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    # Nettoie les données orphelines.
    for block in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.lights,
    ):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


# Définition des variantes d'unités (primitives basiques assemblay p. ex.).
def _character_parts(kind):
    if kind == "gardien":
        return [
            {"type": "cube", "loc": (0, 0, 1.0), "scale": (0.7, 0.5, 1.0)},
            {"type": "icosphere", "loc": (0, 0, 2.2), "scale": (0.45, 0.45, 0.45)},
            {"type": "cube", "loc": (-0.95, 0, 1.3), "scale": (0.25, 0.35, 0.9)},
            {"type": "cube", "loc": (0.9, 0, 1.4), "scale": (0.18, 0.1, 1.1), "rot": (0, 0, 0.5)},
        ]
    if kind == "duelliste":
        return [
            {"type": "cube", "loc": (0, 0, 1.0), "scale": (0.45, 0.4, 1.1)},
            {"type": "icosphere", "loc": (0, 0, 2.3), "scale": (0.4, 0.4, 0.4)},
            {"type": "cube", "loc": (0.7, 0, 1.5), "scale": (0.06, 0.12, 1.0), "rot": (0, 0.6, 0)},
            {"type": "cube", "loc": (-0.7, 0, 1.5), "scale": (0.06, 0.12, 1.0), "rot": (0, -0.6, 0)},
        ]
    if kind == "arcaniste":
        return [
            {"type": "cone", "loc": (0, 0, 1.1), "scale": (0.6, 0.6, 1.3)},
            {"type": "icosphere", "loc": (0, 0, 2.3), "scale": (0.42, 0.42, 0.42)},
            {"type": "torus", "loc": (0.85, 0, 1.8), "scale": (0.4, 0.4, 0.4), "rot": (1.4, 0, 0)},
            {"type": "cylinder", "loc": (-0.9, 0, 1.0), "scale": (0.08, 0.08, 1.2)},
        ]
    # repli générique
    return [
        {"type": "cube", "loc": (0, 0, 1.0), "scale": (0.6, 0.5, 1.0)},
        {"type": "icosphere", "loc": (0, 0, 2.2), "scale": (0.42, 0.42, 0.42)},
    ]


# (unitId, nom interne, couleur dominante) — cohérents avec shared/src/game-data/units.js
MODELS = [
    ("gardien", "gardien", "#6f7d8c"),
    ("duelliste", "duelliste", "#b8562f"),
    ("arcaniste", "arcaniste", "#3f8fbf"),
    # Variantes supplémentaires, rattachées à des unités réelles du catalogue.
    ("rempart", "gardien", "#6f7d8c"),
    ("colosse", "gardien", "#8896a6"),
    ("braise", "duelliste", "#b8562f"),
    ("lame-aube", "duelliste", "#c9a24b"),
    ("etincelle", "arcaniste", "#3f8fbf"),
    ("chantelune", "arcaniste", "#7fbf7a"),
]


def export_glb(name, filepath):
    """Exporte la scène courante en glTF binaire (.glb)."""
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
    )
    print(f"[nexus] Exporté : {filepath}")


def main():
    if not _IN_BLENDER:
        print(
            "[nexus] Ce script doit être lancé DANS Blender :\n"
            "        blender --background --python tools/blender/generate_models.py\n"
            "Les modèles .glb sont optionnels : le client a un rendu procédural de secours."
        )
        return

    print(f"[nexus] Dossier de sortie : {OUTPUT_DIR}")
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    for unit_id, kind, color in MODELS:
        reset_scene()
        create_character(name=unit_id, color=color, parts=_character_parts(kind), decimate_ratio=None)
        filepath = os.path.join(OUTPUT_DIR, f"{unit_id}.glb")
        export_glb(unit_id, filepath)

    print(f"[nexus] Terminé : {len(MODELS)} modèles low-poly générés.")


if __name__ == "__main__":
    main()

# Rendre importable depuis d'autres scripts Blender (ex. batch).
sys.modules.setdefault("nexus_generate_models", sys.modules[__name__])
