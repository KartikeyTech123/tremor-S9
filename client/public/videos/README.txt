BACKGROUND VIDEOS: put your files in THIS folder with these exact names
======================================================================
intro.mp4          Opening film (plays once per tab, Sound on/off buttons)
home.mp4           Home page
about.mp4          About Us
events.mp4         Events
archive.mp4        Archive
sponsors.mp4       Sponsors
members.mp4        Core Members
contact.mp4        Contact Us

After adding a file, also add its line to MEDIA in client/src/config.js
(for example  home: '/videos/home.mp4',). Pages without a line show the
metallic black background.

Make them fast to load (run in the folder with your file):
  ffmpeg -i original.mp4 -vf "scale=1280:-2" -c:v libx264 -crf 30 -preset slow -an -movflags +faststart home.mp4
Use MP4 (H.264). Phone videos in HEVC/H.265 will not play in Chrome.
