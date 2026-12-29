import type { UbicacionRead } from '@/shared/api/types'

export interface UbicacionNode extends UbicacionRead {
  children: UbicacionNode[]
  depth: number
  path: string
}

export function buildUbicacionesTree(items: UbicacionRead[]): UbicacionNode[] {
  const map = new Map<number, UbicacionNode>()
  for (const item of items) {
    map.set(item.id, { ...item, children: [], depth: 0, path: item.nombre })
  }

  const roots: UbicacionNode[] = []
  for (const node of map.values()) {
    if (node.parent_id !== null && node.parent_id !== undefined && map.has(node.parent_id)) {
      map.get(node.parent_id)!.children.push(node)
    } else {
      roots.push(node)
    }
  }

  const sortNodes = (list: UbicacionNode[]) => {
    list.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    for (const n of list) sortNodes(n.children)
  }
  sortNodes(roots)

  const assignMeta = (list: UbicacionNode[], depth: number, prefix: string) => {
    for (const n of list) {
      n.depth = depth
      n.path = prefix ? `${prefix} › ${n.nombre}` : n.nombre
      assignMeta(n.children, depth + 1, n.path)
    }
  }
  assignMeta(roots, 0, '')

  return roots
}

export function flattenUbicacionesTree(nodes: UbicacionNode[]): UbicacionNode[] {
  const result: UbicacionNode[] = []
  const visit = (list: UbicacionNode[]) => {
    for (const n of list) {
      result.push(n)
      visit(n.children)
    }
  }
  visit(nodes)
  return result
}
