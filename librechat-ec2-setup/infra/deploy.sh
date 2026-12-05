#!/usr/bin/env fish

# Deploy the LibreChat EC2 CloudFormation stack.
#
# Usage:
#   ./deploy.sh [--stack <name>] [--region <region>]

argparse -n (status filename) 'h/help' 's/stack=' 'r/region=' -- $argv
or exit 1

if set -q _flag_help
    echo "Usage: "(status filename)" [--stack <name>] [--region <region>]"
    exit 0
end

set -l stack librechat
set -q _flag_stack; and set stack $_flag_stack

set -l region_args
if set -q _flag_region
    set region_args --region $_flag_region
else 
    set region_args --region ap-south-1
end

set -l template (dirname (status filename))/librechat-ec2.yaml

echo "Deploying stack '$stack' from $template ..."

aws cloudformation deploy \
    --stack-name $stack \
    --template-file $template \
    $region_args
or begin
    echo "Deployment failed." >&2
    exit 1
end

echo
echo "Stack outputs:"
aws cloudformation describe-stacks \
    --stack-name $stack \
    $region_args \
    --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' \
    --output table
