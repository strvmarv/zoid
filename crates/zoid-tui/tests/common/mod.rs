use ratatui::buffer::Buffer;

const PLACEHOLDER: &str = "vX.Y.Z";

/// Replaces the crate version in the status bar with a fixed-width stand-in, so
/// a release bump changes no snapshot. Works on the drawn buffer because the
/// `Debug` snapshots record style offsets that move with the version's width.
pub fn mask_version(buf: &mut Buffer, version: &str) {
    let shown = format!("v{version}");
    let len = shown.len() as u16;
    let width = buf.area.width;
    let fits = len < width
        && shown
            .chars()
            .zip(0u16..)
            .all(|(c, x)| buf[(x, 0)].symbol().starts_with(c));
    if !fits {
        return;
    }
    let text = buf[(0, 0)].style();
    let gap = buf[(len, 0)].style();
    let masked = PLACEHOLDER.len() as u16;
    buf.set_string(0, 0, PLACEHOLDER, text);
    for x in masked..len {
        buf[(x, 0)].set_symbol(" ").set_style(gap);
    }
}
