import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MockAPI, initializeMockAPI, getMockAPI } from './mockApi'
import { ValidationError } from './types'
import type { ListableTask } from './types'

function createTask(overrides: Partial<ListableTask> = {}): ListableTask {
  return {
    id: 'task-1',
    title: 'Test task',
    status: 'Open',
    taskType: 'Todo',
    priority: 'Normal',
    dueDate: '2025-01-15',
    startedAt: null,
    endedAt: null,
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 3600000,
    photoCount: 0,
    featuredPhotoUrl: null,
    tags: [],
    updatesCount: 0,
    lastCommentCreatedAt: null,
    coordinatorId: null,
    coordinatorName: null,
    coordinatorInitials: null,
    assignedToId: null,
    assignedToName: null,
    assignedToInitials: null,
    projectId: null,
    projectName: null,
    workOrderId: null,
    workOrderNumber: null,
    areaName: null,
    number: 'T-001',
    ...overrides,
  }
}

function createTasks(count: number): ListableTask[] {
  return Array.from({ length: count }, (_, i) =>
    createTask({ id: `task-${i + 1}`, title: `Task ${i + 1}`, number: `T-${i + 1}` })
  )
}

function mockRandomToSucceed() {
  // shouldFail() returns true when Math.random() < 0.1
  // So returning 0.5 means no failure
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
}

function mockRandomToFail() {
  // Returning 0.05 means shouldFail() returns true
  vi.spyOn(Math, 'random').mockReturnValue(0.05)
}

//  updateTask
describe('MockAPI.updateTask', () => {
  let api: MockAPI

  beforeEach(() => {
    mockRandomToSucceed()
    api = new MockAPI(createTasks(3))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('updates a task title successfully', async () => {
    const result = await api.updateTask('task-1', { title: 'New title' })

    expect(result.title).toBe('New title')
    expect(result.id).toBe('task-1')
    expect(result.updatedAt).toBeGreaterThan(0)

    // Verify persisted in internal store
    const stored = api.getTask('task-1')
    expect(stored?.title).toBe('New title')
  })

  it('updates a task status successfully', async () => {
    const result = await api.updateTask('task-2', { status: 'Completed' })

    expect(result.status).toBe('Completed')
    expect(result.id).toBe('task-2')
  })

  it('sets updatedAt to a recent timestamp', async () => {
    const before = Date.now()
    const result = await api.updateTask('task-1', { title: 'Updated' })
    const after = Date.now()

    expect(result.updatedAt).toBeGreaterThanOrEqual(before)
    expect(result.updatedAt).toBeLessThanOrEqual(after)
  })

  it('throws ValidationError for non-existent task', async () => {
    await expect(
      api.updateTask('task-999', { title: 'Nope' })
    ).rejects.toThrow(ValidationError)

    try {
      await api.updateTask('task-999', { title: 'Nope' })
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError)
      expect((err as ValidationError).messages).toContain('Task not found')
    }
  })

  it('throws ValidationError for empty title', async () => {
    await expect(
      api.updateTask('task-1', { title: '   ' })
    ).rejects.toThrow(ValidationError)

    try {
      await api.updateTask('task-1', { title: '' })
    } catch (err) {
      expect((err as ValidationError).messages).toContain('Title cannot be empty')
    }
  })

  it('throws ValidationError on simulated network failure', async () => {
    mockRandomToFail()

    await expect(
      api.updateTask('task-1', { title: 'Should fail' })
    ).rejects.toThrow(ValidationError)

    try {
      await api.updateTask('task-1', { title: 'Should fail' })
    } catch (err) {
      expect((err as ValidationError).messages[0]).toMatch(/Network error/)
    }
  })

  it('does not mutate task on network failure', async () => {
    const originalTitle = api.getTask('task-1')!.title

    mockRandomToFail()

    try {
      await api.updateTask('task-1', { title: 'Should fail' })
    } catch {
      // expected
    }

    expect(api.getTask('task-1')!.title).toBe(originalTitle)
  })

  it('preserves other fields when updating title', async () => {
    const original = api.getTask('task-1')!
    const result = await api.updateTask('task-1', { title: 'New title' })

    expect(result.status).toBe(original.status)
    expect(result.priority).toBe(original.priority)
    expect(result.dueDate).toBe(original.dueDate)
    expect(result.tags).toEqual(original.tags)
    expect(result.number).toBe(original.number)
  })
})

//  updateTasksBatch
describe('MockAPI.updateTasksBatch', () => {
  let api: MockAPI

  beforeEach(() => {
    mockRandomToSucceed()
    api = new MockAPI(createTasks(5))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('updates multiple tasks at once', async () => {
    const result = await api.updateTasksBatch(
      ['task-1', 'task-2', 'task-3'],
      { status: 'Completed' }
    )

    expect(result).toHaveLength(3)
    expect(result.every(t => t.status === 'Completed')).toBe(true)

    // Verify persisted
    expect(api.getTask('task-1')!.status).toBe('Completed')
    expect(api.getTask('task-2')!.status).toBe('Completed')
    expect(api.getTask('task-3')!.status).toBe('Completed')
  })

  it('does not modify tasks not in the batch', async () => {
    const originalTask4 = { ...api.getTask('task-4')! }

    await api.updateTasksBatch(['task-1', 'task-2'], { status: 'Canceled' })

    const task4After = api.getTask('task-4')!
    expect(task4After.status).toBe(originalTask4.status)
    expect(task4After.updatedAt).toBe(originalTask4.updatedAt)
  })

  it('gives all updated tasks the same updatedAt timestamp', async () => {
    const result = await api.updateTasksBatch(
      ['task-1', 'task-2', 'task-3'],
      { status: 'InReview' }
    )

    const timestamps = result.map(t => t.updatedAt)
    expect(new Set(timestamps).size).toBe(1) 
  })

  it('returns tasks in the same order as input IDs', async () => {
    const result = await api.updateTasksBatch(
      ['task-3', 'task-1', 'task-5'],
      { status: 'InProgress' }
    )

    expect(result[0].id).toBe('task-3')
    expect(result[1].id).toBe('task-1')
    expect(result[2].id).toBe('task-5')
  })

  it('throws ValidationError for empty taskIds array', async () => {
    await expect(
      api.updateTasksBatch([], { status: 'Completed' })
    ).rejects.toThrow(ValidationError)

    try {
      await api.updateTasksBatch([], { status: 'Completed' })
    } catch (err) {
      expect((err as ValidationError).messages).toContain('No task IDs provided')
    }
  })

  it('throws ValidationError when ANY taskId is missing', async () => {
    await expect(
      api.updateTasksBatch(['task-1', 'task-999', 'task-2'], { status: 'Completed' })
    ).rejects.toThrow(ValidationError)

    try {
      await api.updateTasksBatch(['task-1', 'task-999'], { status: 'Completed' })
    } catch (err) {
      expect((err as ValidationError).messages[0]).toMatch(/Tasks not found/)
      expect((err as ValidationError).messages[0]).toContain('task-999')
    }
  })

  it('does not update ANY task if one ID is missing', async () => {
    const original1 = { ...api.getTask('task-1')! }
    const original2 = { ...api.getTask('task-2')! }

    try {
      await api.updateTasksBatch(['task-1', 'task-2', 'task-999'], { status: 'Completed' })
    } catch {
      // expected
    }

    // Neither task-1 nor task-2 should have been modified
    expect(api.getTask('task-1')!.status).toBe(original1.status)
    expect(api.getTask('task-1')!.updatedAt).toBe(original1.updatedAt)
    expect(api.getTask('task-2')!.status).toBe(original2.status)
  })

  it('throws ValidationError for empty title in batch', async () => {
    await expect(
      api.updateTasksBatch(['task-1', 'task-2'], { title: '  ' })
    ).rejects.toThrow(ValidationError)

    try {
      await api.updateTasksBatch(['task-1'], { title: '' })
    } catch (err) {
      expect((err as ValidationError).messages).toContain('Title cannot be empty')
    }
  })

  it('throws ValidationError on simulated network failure', async () => {
    mockRandomToFail()

    await expect(
      api.updateTasksBatch(['task-1', 'task-2'], { status: 'Completed' })
    ).rejects.toThrow(ValidationError)
  })

  it('does not mutate any tasks on network failure', async () => {
    const originals = api.getAllTasks().map(t => ({ ...t }))

    mockRandomToFail()

    try {
      await api.updateTasksBatch(['task-1', 'task-2'], { status: 'Completed' })
    } catch {
      // expected
    }

    for (const orig of originals) {
      const current = api.getTask(orig.id)!
      expect(current.status).toBe(orig.status)
      expect(current.updatedAt).toBe(orig.updatedAt)
    }
  })
})