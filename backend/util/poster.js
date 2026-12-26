const fs = require('fs').promises;
const path = require('path');

const uploadDirectory = path.join(__dirname, '..', 'uploads', 'events');
const posterUrlPrefix = '/uploads/events/';

exports.uploadDirectory = uploadDirectory;

exports.getPosterUrl = (file) => {
  if (!file) {
    return null;
  }

  return `${posterUrlPrefix}${file.filename}`;
};

exports.removePoster = async (posterUrl) => {
  if (!posterUrl) {
    return;
  }

  if (!posterUrl.startsWith(posterUrlPrefix)) {
    throw new Error('Invalid event poster path');
  }

  const filename = posterUrl.slice(posterUrlPrefix.length);
  if (!filename || path.basename(filename) !== filename) {
    throw new Error('Invalid event poster path');
  }

  try {
    await fs.unlink(path.join(uploadDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
};
