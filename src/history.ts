// What was done, in order, so that it can be undone. A pull of the knife and a colour that was taken are both a deed: something that can be put back.
export type Deed = { name: string; readonly bytes: number; undo(): void; redo(): void };
export class History {
  private done: Deed[] = [];
  private undone: Deed[] = [];
  private most: number;
  constructor(most: number) {
    this.most = most; // bytes. The oldest deeds are forgotten first, but never the last one
  }
  get nextUndo() {
    return this.done.at(-1)?.name ?? null;
  }
  get nextRedo() {
    return this.undone.at(-1)?.name ?? null;
  }
  add(d: Deed) {
    this.undone = [];
    this.done.push(d);
    this.trim();
  }
  trim() {
    let sum = 0;
    for (let i = this.done.length - 1; i >= 0; i--) {
      sum += this.done[i].bytes;
      if (sum > this.most && i < this.done.length - 1) {
        this.done.splice(0, i + 1);
        return;
      }
    }
  }
  undo(): Deed | null {
    const d = this.done.pop();
    if (!d) return null;
    d.undo();
    this.undone.push(d);
    return d;
  }
  redo(): Deed | null {
    const d = this.undone.pop();
    if (!d) return null;
    d.redo();
    this.done.push(d);
    return d;
  }
  // forgets the deeds of one kind, when what they would put back is not there any more
  forget(which: (d: Deed) => boolean) {
    this.done = this.done.filter((d) => !which(d));
    this.undone = this.undone.filter((d) => !which(d));
  }
}
