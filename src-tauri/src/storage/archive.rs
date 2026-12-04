use crate::error::{AppError, AppResult};
use std::io::{Read, Write};

/// Проверяет, является ли запись ZIP-архива символической ссылкой Unix.
pub fn is_zip_symlink<R: Read>(entry: &zip::read::ZipFile<'_, R>) -> bool {
    entry
        .unix_mode()
        .map(|mode| mode & 0o170000 == 0o120000)
        .unwrap_or(false)
}

/// Потоково копирует из `reader` в `writer`, контролируя реальное число
/// распакованных байт независимо от заголовка `entry.size()` в ZIP.
pub fn copy_bounded<R: Read, W: Write>(
    reader: &mut R,
    writer: &mut W,
    remaining: u64,
    limit_msg: &str,
) -> AppResult<u64> {
    let mut limited = reader.take(remaining.saturating_add(1));
    let mut buf = [0u8; 32 * 1024];
    let mut written = 0u64;

    loop {
        let read = limited.read(&mut buf)?;
        if read == 0 {
            break;
        }
        written = written.saturating_add(read as u64);
        if written > remaining {
            return Err(AppError::Validation(limit_msg.into()));
        }
        writer.write_all(&buf[..read])?;
    }

    Ok(written)
}

/// Читает из `reader` в память с жёстким лимитом на фактический объём байт.
pub fn read_bounded<R: Read>(
    reader: &mut R,
    max_bytes: u64,
    limit_msg: &str,
) -> AppResult<Vec<u8>> {
    let mut out = Vec::new();
    copy_bounded(reader, &mut out, max_bytes, limit_msg)?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::{copy_bounded, read_bounded};
    use std::io::Cursor;

    #[test]
    fn read_bounded_accepts_exact_limit_and_rejects_overflow() {
        let data = vec![42u8; 64];
        let mut cursor = Cursor::new(&data);
        let ok = read_bounded(&mut cursor, 64, "too big").unwrap();
        assert_eq!(ok.len(), 64);

        let mut cursor = Cursor::new(&data);
        let err = read_bounded(&mut cursor, 63, "too big").unwrap_err();
        assert!(err.to_string().contains("too big"));
    }

    #[test]
    fn copy_bounded_tracks_actual_bytes() {
        let data = vec![1u8; 1024];
        let mut out = Vec::new();
        let written = copy_bounded(&mut Cursor::new(&data), &mut out, 2048, "limit").unwrap();
        assert_eq!(written, 1024);
        assert_eq!(out.len(), 1024);

        let mut out_overflow = Vec::new();
        assert!(copy_bounded(&mut Cursor::new(&data), &mut out_overflow, 512, "limit").is_err());
    }
}
