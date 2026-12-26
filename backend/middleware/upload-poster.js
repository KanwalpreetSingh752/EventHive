const { randomUUID } = require('crypto');
const fs = require('fs');
const fsPromises = fs.promises;
const multer = require('multer');

const { uploadDirectory } = require('../util/poster');

const allowedTypes = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

const storage = multer.diskStorage({
  destination(req, file, callback) {
    fs.mkdir(uploadDirectory, { recursive: true }, (error) => {
      callback(error, uploadDirectory);
    });
  },
  filename(req, file, callback) {
    callback(null, `${randomUUID()}${allowedTypes[file.mimetype]}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter(req, file, callback) {
    if (!allowedTypes[file.mimetype]) {
      const error = new Error('Poster must be a JPEG, PNG, or WebP image');
      error.statusCode = 422;
      callback(error);
      return;
    }

    callback(null, true);
  }
}).single('poster');

async function hasMatchingSignature(filePath, mimeType) {
  const handle = await fsPromises.open(filePath, 'r');
  const header = Buffer.alloc(12);

  try {
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const bytes = header.subarray(0, bytesRead);

    if (mimeType === 'image/jpeg') {
      return bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    }

    if (mimeType === 'image/png') {
      return bytes.length >= 8 && bytes.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      );
    }

    return mimeType === 'image/webp'
      && bytes.length >= 12
      && bytes.toString('ascii', 0, 4) === 'RIFF'
      && bytes.toString('ascii', 8, 12) === 'WEBP';
  } finally {
    await handle.close();
  }
}

module.exports = (req, res, next) => {
  upload(req, res, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) {
        error.statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      }
      next(error);
      return;
    }

    if (!req.file) {
      next();
      return;
    }

    hasMatchingSignature(req.file.path, req.file.mimetype)
      .then((isValidImage) => {
        if (isValidImage) {
          next();
          return;
        }

        const invalidImageError = new Error('Uploaded file is not a valid image');
        invalidImageError.statusCode = 422;
        return fsPromises.unlink(req.file.path).then(() => next(invalidImageError));
      })
      .catch(next);
  });
};
