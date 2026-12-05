#!/usr/bin/env fish

# Delete the LibreChat EC2 CloudFormation stack (terminates the instance).
#
# Usage:
#   ./undeploy.sh [--stack <name>] [--region <region>] [--yes]

argparse -n (status filename) 'h/help' 's/stack=' 'r/region=' 'y/yes' -- $argv
or exit 1

if set -q _flag_help
    echo "Usage: "(status filename)" [--stack <name>] [--region <region>] [--yes]"
    exit 0
end

set -l stack librechat
set -q _flag_stack; and set stack $_flag_stack

set -l region_args
if set -q _flag_region
    set region_args --region $_flag_region
end

if not set -q _flag_yes
    read -l -P "Delete stack '$stack'? This terminates the instance. [y/N] " answer
    if not contains -- $answer y Y
        echo "Aborted."
        exit 0
    end
end

echo "Deleting stack '$stack' ..."

aws cloudformation delete-stack --stack-name $stack $region_args
or begin
    echo "Failed to start stack deletion." >&2
    exit 1
end

aws cloudformation wait stack-delete-complete --stack-name $stack $region_args
or begin
    echo "Stack deletion did not complete successfully." >&2
    exit 1
end

echo "Stack '$stack' deleted."
