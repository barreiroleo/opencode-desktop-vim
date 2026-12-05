/** CM5 position. The vim core creates and compares these by field. */
export class Pos {
  sticky?: string
  constructor(
    public line: number,
    public ch: number,
  ) {}
}

export const copyPos = (p: { line: number; ch: number }) => new Pos(p.line, p.ch)
