from __future__ import annotations

import ast
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

SKIP_DIRS = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    "alembic",
    "migrations",
    "dist",
    "build",
    "web",
}
SKIP_DIR_SUFFIXES = (".egg-info",)
STDLIB = set(sys.stdlib_module_names)


@dataclass(frozen=True)
class GraphNode:
    id: str
    kind: str
    name: str
    parentId: str | None
    path: str
    startLine: int
    endLine: int
    linesOfCode: int


@dataclass(frozen=True)
class GraphEdge:
    from_: str
    to: str
    kind: str
    confidence: str

    def to_json(self) -> dict[str, str]:
        return {
            "from": self.from_,
            "to": self.to,
            "kind": self.kind,
            "confidence": self.confidence,
        }


@dataclass(frozen=True)
class ParseError:
    path: str
    message: str


def analyze_repo(root: Path) -> dict:
    root = root.resolve()
    files = list(_iter_python_files(root))
    modules = _module_index(root, files)
    nodes = _build_nodes(root, files)
    edges: dict[tuple[str, str], GraphEdge] = {}
    errors: list[ParseError] = []
    exports = _collect_reexports(root, files, modules)

    for file_path in files:
        rel = _rel(root, file_path)
        try:
            source = file_path.read_text(encoding="utf-8")
            tree = ast.parse(source, filename=rel)
        except (OSError, SyntaxError, UnicodeDecodeError) as exc:
            errors.append(ParseError(rel, str(exc)))
            continue

        current_module = modules.file_to_module[rel]
        is_package = file_path.name == "__init__.py"
        for target in _imported_files(
            tree,
            current_module=current_module,
            is_package=is_package,
            modules=modules,
            exports=exports,
        ):
            if target == rel:
                continue
            edges[(rel, target)] = GraphEdge(rel, target, "import", "certain")

    return {
        "root": str(root),
        "nodes": [asdict(node) for node in nodes],
        "edges": [edge.to_json() for edge in edges.values()],
        "errors": [asdict(error) for error in errors],
    }


@dataclass
class ModuleIndex:
    file_to_module: dict[str, str]
    module_to_file: dict[str, str]


def _iter_python_files(root: Path) -> list[Path]:
    found: list[Path] = []
    for path in root.rglob("*.py"):
        if path.name.startswith("._"):
            continue
        if any(_skip_dir(part) for part in path.relative_to(root).parts[:-1]):
            continue
        found.append(path)
    return sorted(found)


def _skip_dir(name: str) -> bool:
    return name in SKIP_DIRS or name.endswith(SKIP_DIR_SUFFIXES)


def _rel(root: Path, path: Path) -> str:
    return path.relative_to(root).as_posix()


def _module_index(root: Path, files: list[Path]) -> ModuleIndex:
    file_to_module: dict[str, str] = {}
    module_to_file: dict[str, str] = {}
    for file_path in files:
        rel = _rel(root, file_path)
        module = _path_to_module(rel)
        file_to_module[rel] = module
        module_to_file[module] = rel
    return ModuleIndex(file_to_module, module_to_file)


def _path_to_module(rel: str) -> str:
    path = Path(rel)
    parts = list(path.parts)
    if parts[-1] == "__init__.py":
        parts = parts[:-1]
    else:
        parts[-1] = path.stem
    return ".".join(parts)


def _build_nodes(root: Path, files: list[Path]) -> list[GraphNode]:
    nodes: list[GraphNode] = []
    folders: set[str] = set()

    for file_path in files:
        rel = _rel(root, file_path)
        parent = str(Path(rel).parent)
        while parent not in {".", ""}:
            folders.add(parent)
            parent = str(Path(parent).parent)

        source = ""
        try:
            source = file_path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            source = ""
        lines = source.splitlines()
        nodes.append(
            GraphNode(
                id=rel,
                kind="file",
                name=file_path.name,
                parentId=None if Path(rel).parent.as_posix() == "." else Path(rel).parent.as_posix(),
                path=rel,
                startLine=1,
                endLine=max(len(lines), 1),
                linesOfCode=sum(1 for line in lines if line.strip()),
            )
        )
        nodes.extend(_symbol_nodes(rel, source, lines))

    for folder in sorted(folders):
        parent = Path(folder).parent.as_posix()
        nodes.append(
            GraphNode(
                id=folder,
                kind="folder",
                name=Path(folder).name,
                parentId=None if parent == "." else parent,
                path=folder,
                startLine=1,
                endLine=1,
                linesOfCode=0,
            )
        )

    return nodes


def _symbol_nodes(rel: str, source: str, lines: list[str]) -> list[GraphNode]:
    if not source:
        return []
    try:
        tree = ast.parse(source, filename=rel)
    except SyntaxError:
        return []

    nodes: list[GraphNode] = []

    def add_symbol(node: ast.AST, kind: str, qualname: str, parent_id: str) -> None:
        start = getattr(node, "lineno", 1)
        end = getattr(node, "end_lineno", start) or start
        body = lines[start - 1 : end]
        nodes.append(
            GraphNode(
                id=f"{rel}::{qualname}",
                kind=kind,
                name=qualname,
                parentId=parent_id,
                path=rel,
                startLine=start,
                endLine=end,
                linesOfCode=sum(1 for line in body if line.strip()),
            )
        )

    def walk(node: ast.AST, prefix: str, parent_id: str) -> None:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.ClassDef):
                qualname = f"{prefix}{child.name}" if prefix else child.name
                add_symbol(child, "class", qualname, parent_id)
                walk(child, f"{qualname}.", f"{rel}::{qualname}")
            elif isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)):
                qualname = f"{prefix}{child.name}" if prefix else child.name
                add_symbol(child, "function", qualname, parent_id)
                walk(child, f"{qualname}.", parent_id)

    walk(tree, "", rel)
    return nodes


def _collect_reexports(
    root: Path,
    files: list[Path],
    modules: ModuleIndex,
) -> dict[str, dict[str, str]]:
    exports: dict[str, dict[str, str]] = {}
    for file_path in files:
        if file_path.name != "__init__.py":
            continue
        rel = _rel(root, file_path)
        module = modules.file_to_module[rel]
        try:
            tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=rel)
        except (OSError, SyntaxError, UnicodeDecodeError):
            continue
        mapping: dict[str, str] = {}
        for node in ast.walk(tree):
            if not isinstance(node, ast.ImportFrom):
                continue
            target_module = _resolve_from_module(
                current_module=module,
                is_package=True,
                level=node.level,
                module=node.module,
            )
            if target_module is None:
                continue
            for alias in node.names:
                if alias.name == "*":
                    continue
                origin = _follow_export(
                    target_module,
                    alias.name,
                    modules,
                    exports,
                    seen=set(),
                )
                mapping[alias.asname or alias.name] = origin or _module_file(
                    target_module, modules
                ) or ""
        exports[module] = {name: path for name, path in mapping.items() if path}
    return exports


def _imported_files(
    tree: ast.AST,
    *,
    current_module: str,
    is_package: bool,
    modules: ModuleIndex,
    exports: dict[str, dict[str, str]],
) -> set[str]:
    targets: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                target = _resolve_local_module(alias.name, modules)
                if target:
                    targets.add(target)
        elif isinstance(node, ast.ImportFrom):
            resolved = _resolve_from_module(
                current_module=current_module,
                is_package=is_package,
                level=node.level,
                module=node.module,
            )
            if resolved is None:
                continue
            if resolved.split(".")[0] in STDLIB:
                continue
            module_file = _resolve_local_module(resolved, modules)
            if module_file is None and node.level == 0:
                continue
            for alias in node.names:
                if alias.name == "*":
                    if module_file:
                        targets.add(module_file)
                    continue
                child = f"{resolved}.{alias.name}" if resolved else alias.name
                child_file = modules.module_to_file.get(child)
                if child_file:
                    targets.add(child_file)
                    continue
                reexport = _follow_export(
                    resolved,
                    alias.name,
                    modules,
                    exports,
                    seen=set(),
                )
                if reexport:
                    targets.add(reexport)
                elif module_file:
                    targets.add(module_file)
    return targets


def _resolve_from_module(
    *,
    current_module: str,
    is_package: bool,
    level: int,
    module: str | None,
) -> str | None:
    if level == 0:
        return module

    package_parts = current_module.split(".")
    if not is_package:
        package_parts = package_parts[:-1]
    if level > 1:
        cut = level - 1
        if cut > len(package_parts):
            return None
        package_parts = package_parts[:-cut]
    if module:
        package_parts.extend(module.split("."))
    return ".".join(part for part in package_parts if part)


def _resolve_local_module(module: str, modules: ModuleIndex) -> str | None:
    if not module or module.split(".")[0] in STDLIB:
        return None
    if module in modules.module_to_file:
        return modules.module_to_file[module]
    parts = module.split(".")
    for index in range(len(parts) - 1, 0, -1):
        candidate = ".".join(parts[:index])
        if candidate in modules.module_to_file:
            return modules.module_to_file[candidate]
    return None


def _module_file(module: str, modules: ModuleIndex) -> str | None:
    return modules.module_to_file.get(module)


def _follow_export(
    module: str,
    name: str,
    modules: ModuleIndex,
    exports: dict[str, dict[str, str]],
    seen: set[tuple[str, str]],
) -> str | None:
    key = (module, name)
    if key in seen:
        return None
    seen.add(key)

    child = f"{module}.{name}"
    if child in modules.module_to_file:
        return modules.module_to_file[child]

    mapped = exports.get(module, {}).get(name)
    if mapped:
        return mapped

    module_file = modules.module_to_file.get(module)
    if module_file and module_file.endswith("__init__.py"):
        return None
    return module_file
