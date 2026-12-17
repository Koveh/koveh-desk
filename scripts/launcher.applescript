on run
	set homePath to POSIX path of (path to home folder)
	do shell script "/bin/bash --noprofile --norc " & quoted form of (homePath & "Library/Scripts/koveh-desk-launch.sh") & " >/dev/null 2>&1 &"
end run
